import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PersonModule } from './infrastructure/modules/person.module';
import { CommitteeMembershipModule } from './infrastructure/modules/committee-membership.module';
import { CommunityHallmodule } from './infrastructure/modules/community-hall.module';
import { ChildModule } from './infrastructure/modules/child.module';
import { AuthModule } from './infrastructure/modules/auth.module';
import { UserModule } from './infrastructure/modules/user.module';
import { AlertChildModule } from './infrastructure/modules/alert-child.module';
import { RequestInfoMiddleware } from './infrastructure/middlewares/request-info.middleware';
import { AppGateway } from './infrastructure/websockets/app-gateway.socket';
import { CommitteeModule } from './infrastructure/modules/committee.module';
import { ContextModule } from './common/contexts/context.module';
import { AuditModule } from './infrastructure/modules/audit.module';
import { SessionModule } from './infrastructure/modules/session.module';
import { AdminDashboardModule } from './infrastructure/modules/admin-dashboard.module';
import { AdminUsersModule } from './infrastructure/modules/admin-users.module';
import { CaregiverAttendanceModule } from './infrastructure/modules/caregiver-attendance.module';
import { ServerTimeModule } from './infrastructure/modules/server-time.module';

@Module({
  imports: [
    ContextModule,
    PersonModule,
    CommitteeMembershipModule,
    CommunityHallmodule,
    ChildModule,
    AuthModule,
    UserModule,
    AlertChildModule,
    CommitteeModule,
    AuditModule,
    SessionModule,
    AdminDashboardModule,
    AdminUsersModule,
    CaregiverAttendanceModule,
    ServerTimeModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestInfoMiddleware).forRoutes('*');
  }
}
