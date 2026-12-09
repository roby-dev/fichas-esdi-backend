import { Module } from '@nestjs/common';
import { ServerTimeController } from '../controllers/server-time.controller';

@Module({ controllers: [ServerTimeController] })
export class ServerTimeModule {}
