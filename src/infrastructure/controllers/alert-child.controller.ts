import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Param,
  UploadedFile,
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
import { BulkUpdateDto } from 'src/application/dtos/alert-child/bulk-update.dto';
import { UpdateChildrenFromExcelUseCase } from 'src/application/use-cases/alert-child/update-children-from-excel.use-case';
import type { ExcelImportSummary } from 'src/application/interfaces/excel-import-result.interface';
import { AlertChildResponseDto } from 'src/application/dtos/alert-child/alert-child-response.dto';
import { AlertChildService } from 'src/application/services/alert-child.service';
import { CommitteeScopeService } from 'src/application/services/committee-scope.service';
import { CurrentUserRoles } from 'src/common/decorators/user.decorator';
import { ChildResponseDto } from 'src/application/dtos/child/child-response.dto';

@ApiTags('alert-child')
@Controller('alert-child')
@ApiBearerAuth('access-token')
export class AlertChildController {
  constructor(
    private readonly updateChildrenFromExcelUseCase: UpdateChildrenFromExcelUseCase,
    private readonly service: AlertChildService,
    private readonly scope: CommitteeScopeService,
  ) {}

  @Post('bulk-update')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: BulkUpdateDto })
  @ApiOperation({ summary: 'Bulk update children from an Excel file' })
  @ApiResponse({ status: 200 })
  async bulkUpdateFromExcel(
    @Body() dto: Omit<BulkUpdateDto, 'file'>,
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

  @Get('')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obtener niños por usuario logeado' })
  @ApiResponse({ status: 200, type: [AlertChildResponseDto] })
  async findAllByUser(
    @CurrentUserRoles() roles: string[],
  ): Promise<AlertChildResponseDto[]> {
    return await this.service.findAllByCurrentUser(roles);
  }

  @Get('committee/:committeeCode')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obtener niños por usuario logeado y comité' })
  @ApiResponse({ status: 200, type: [AlertChildResponseDto] })
  async findAllByUserAndCommittee(
    @Param('committeeCode') committeeCode: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<AlertChildResponseDto[]> {
    return await this.service.findAllByCurrentUserAndCommitteeCode(
      committeeCode,
      roles,
    );
  }
}
