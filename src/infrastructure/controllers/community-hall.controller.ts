import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CreateCommunityHallDto } from 'src/application/dtos/community-hall/create-community-hall.dto';
import { CommunityHallResponseDto } from 'src/application/dtos/community-hall/community-hall-response.dto';
import { CommunityHallService } from 'src/application/services/community-hall.service';
import { ValidateObjectIdPipe } from 'src/common/pipes/validate-obect-id.pipe';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../guards/roles.decorator';
import { CurrentUserRoles } from 'src/common/decorators/user.decorator';
import { DEFAULT_PAGE_LIMIT } from 'src/common/constants/pagination.constants';

@ApiTags('community-halls')
@Controller('community-halls')
export class CommunityHallController {
  constructor(private readonly service: CommunityHallService) {}

  @Post()
  @ApiBearerAuth('access-token')
  @UseGuards(RolesGuard)
  @Roles(['admin'])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear nuevo local comunal (solo admin)' })
  @ApiResponse({ status: 201, type: CommunityHallResponseDto })
  async create(
    @Body() createDto: CreateCommunityHallDto,
  ): Promise<CommunityHallResponseDto> {
    return await this.service.create(createDto);
  }

  @Get()
  @ApiBearerAuth('access-token')
  @UseGuards(RolesGuard)
  @Roles(['admin'])
  @ApiOperation({ summary: 'Obtener todos los locales comunales' })
  @ApiResponse({ status: 200, type: [CommunityHallResponseDto] })
  async findAll(
    @Query('limit') limit = String(DEFAULT_PAGE_LIMIT),
    @Query('offset') offset = '0',
  ): Promise<CommunityHallResponseDto[]> {
    return await this.service.findAll(Number(limit), Number(offset));
  }

  @Get(':id')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obtener local comunal por ID' })
  @ApiResponse({ status: 200, type: CommunityHallResponseDto })
  async findOne(
    @Param('id', ValidateObjectIdPipe) id: string,
    @CurrentUserRoles() roles: string[],
  ): Promise<CommunityHallResponseDto> {
    return await this.service.findById(id, roles);
  }

  @Get('by-committee/:id')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Obtener todos los locales comunales por comité',
  })
  @ApiResponse({ status: 200, type: [CommunityHallResponseDto] })
  async findAllByCommittee(
    @Param('id', ValidateObjectIdPipe) id: string,
    @CurrentUserRoles() roles: string[],
    @Query('limit') limit = String(DEFAULT_PAGE_LIMIT),
    @Query('offset') offset = '0',
  ): Promise<CommunityHallResponseDto[]> {
    return await this.service.findAllByCommitteeRef(
      id,
      roles,
      Number(limit),
      Number(offset),
    );
  }
}
