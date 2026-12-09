import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BUSINESS_TIME_ZONE,
  limaDateString,
  limaTimeString,
} from 'src/common/utils/functions';

export interface ServerTimeResponse {
  instant: string;
  timeZone: string;
  date: string;
  time: string;
}

@ApiTags('server-time')
@Controller('server-time')
@ApiBearerAuth('access-token')
export class ServerTimeController {
  @Get()
  @ApiOperation({ summary: 'Hora actual del servidor y fecha y hora de Lima' })
  getServerTime(): ServerTimeResponse {
    return {
      instant: new Date().toISOString(),
      timeZone: BUSINESS_TIME_ZONE,
      date: limaDateString(),
      time: limaTimeString(),
    };
  }
}
