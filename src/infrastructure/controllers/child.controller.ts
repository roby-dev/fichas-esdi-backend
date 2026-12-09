import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CreateChildDto } from 'src/application/dtos/child/create-child.dto';
import { UpdateChildDto } from 'src/application/dtos/child/update-child.dto';
import { ChildResponseDto } from 'src/application/dtos/child/child-response.dto';
import { UserWithChildrenDto } from 'src/application/dtos/child/user-with-children.dto';
import { ChildService } from 'src/application/services/child.service';
import { ChildAlertSignalService } from 'src/application/services/child-alert-signal.service';
import { CommitteeScopeService } from 'src/application/services/committee-scope.service';
import { ChildAlertSignalResponseDto } from 'src/application/dtos/child/child-alert-signal-response.dto';
import { ImportChildrenExcelDto } from 'src/application/dtos/child/import-children-excel.dto';
import { UpdateChildrenFromExcelUseCase } from 'src/application/use-cases/child/update-children-from-excel.use-case';
import type { ExcelImportSummary } from 'src/application/interfaces/excel-import-result.interface';
import { ValidateObjectIdPipe } from 'src/common/pipes/validate-obect-id.pipe';
import { CurrentUserRoles } from 'src/common/decorators/user.decorator';
import { Roles } from '../guards/roles.decorator';
import { RolesGuard } from '../guards/roles.guard';
import { DEFAULT_PAGE_LIMIT } from 'src/common/constants/pagination.constants';

@ApiTags('children')
@Controller('children')
@ApiBearerAuth('access-token')
export class ChildController {
  constructor(
    private readonly service: ChildService,
    private readonly alertSignals: ChildAlertSignalService,
    private readonly updateChildrenFromExcelUseCase: UpdateChildrenFromExcelUseCase,
    private readonly scope: CommitteeScopeService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear un nuevo niño' })
  @ApiResponse({ status: 201, type: ChildResponseDto })
  async create(
    @Body() dto: CreateChildDto,
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildResponseDto> {
    return this.service.create(dto, roles);
  }

  @Get()
  @ApiOperation({ summary: 'Obtener los niños de los comités del usuario' })
  @ApiResponse({ status: 200, type: [ChildResponseDto] })
  async findAll(
    @CurrentUserRoles() roles: string[],
    @Query('limit') limit = String(DEFAULT_PAGE_LIMIT),
    @Query('offset') offset = '0',
  ): Promise<ChildResponseDto[]> {
    return this.service.findAllByCurrentUser(
      roles,
      Number(limit),
      Number(offset),
    );
  }

  @Get('by-user')
  @ApiOperation({ summary: 'Obtener los niños de los comités del usuario' })
  @ApiResponse({ status: 200, type: [ChildResponseDto] })
  async findAllByUser(
    @CurrentUserRoles() roles: string[],
    @Query('limit') limit = String(DEFAULT_PAGE_LIMIT),
    @Query('offset') offset = '0',
  ): Promise<ChildResponseDto[]> {
    return this.service.findAllByCurrentUser(
      roles,
      Number(limit),
      Number(offset),
    );
  }

  @Get('grouped-by-user')
  @UseGuards(RolesGuard)
  @Roles(['admin'])
  @ApiOperation({ summary: 'Obtener todos los usuarios con sus niños registrados' })
  @ApiResponse({ status: 200, type: [UserWithChildrenDto] })
  async findGroupedByUser(): Promise<UserWithChildrenDto[]> {
    return this.service.findAllGroupedByUser();
  }

  @Get('by-committee/:id')
  @ApiOperation({ summary: 'Obtener todos los niños por ID de comité' })
  @ApiResponse({ status: 200, type: [ChildResponseDto] })
  async findAllByCommittee(
    @Param('id', ValidateObjectIdPipe) id: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildResponseDto[]> {
    return this.service.findAllByCommittee(id, roles);
  }

  @Post('import-excel')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ImportChildrenExcelDto })
  @ApiOperation({ summary: 'Bulk update children from an Excel file' })
  @ApiResponse({ status: 200 })
  async importExcel(
    @Body() dto: Omit<ImportChildrenExcelDto, 'file'>,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUserRoles() roles: string[],
  ): Promise<{
    ok: boolean;
    message: string;
    data: ChildResponseDto[];
    summary: ExcelImportSummary;
  }> {
    await this.scope.ensureCanAccessCommitteeCode(dto.committeeId, roles);

    if (!file) {
      throw new BadRequestException('File is required.');
    }

    const allowedMimeTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Invalid file type. Only .xls or .xlsx files are allowed.',
      );
    }

    const { children, summary } =
      await this.updateChildrenFromExcelUseCase.execute(file, dto.committeeId);

    return {
      ok: true,
      message: 'Niños actualizados correctamente',
      data: children.map(ChildResponseDto.fromDomain),
      summary,
    };
  }

  @Get('alert-signals')
  @ApiOperation({ summary: 'Obtener las señales de alerta de los niños del usuario' })
  @ApiResponse({ status: 200, type: [ChildAlertSignalResponseDto] })
  async findAlertSignals(
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildAlertSignalResponseDto[]> {
    return this.alertSignals.findAllByCurrentUser(roles);
  }

  @Get('alert-signals/committee/:committeeCode')
  @ApiOperation({ summary: 'Obtener las señales de alerta de los niños de un comité' })
  @ApiResponse({ status: 200, type: [ChildAlertSignalResponseDto] })
  async findAlertSignalsByCommittee(
    @Param('committeeCode') committeeCode: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildAlertSignalResponseDto[]> {
    return this.alertSignals.findAllByCurrentUserAndCommitteeCode(
      committeeCode,
      roles,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener niño por ID' })
  @ApiResponse({ status: 200, type: ChildResponseDto })
  async findById(
    @Param('id', ValidateObjectIdPipe) id: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildResponseDto> {
    return this.service.findById(id, roles);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar datos de un niño' })
  @ApiResponse({ status: 200, type: ChildResponseDto })
  async update(
    @Param('id', ValidateObjectIdPipe) id: string,
    @Body() dto: UpdateChildDto,
    @CurrentUserRoles() roles: string[],
  ): Promise<ChildResponseDto> {
    return this.service.update(id, dto, roles);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un niño' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param('id', ValidateObjectIdPipe) id: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<void> {
    await this.service.delete(id, roles);
  }
}
