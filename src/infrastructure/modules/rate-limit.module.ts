import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { RATE_LIMIT_WINDOW_MS } from 'src/common/constants/rate-limit.constants';

/**
 * Registra el almacén de límites de peticiones que usan los endpoints públicos.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: RATE_LIMIT_WINDOW_MS, limit: 1000 }]),
  ],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
