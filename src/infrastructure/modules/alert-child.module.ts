import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from './auth.module';
import { AlertChildController } from '../controllers/alert-child.controller';
import { UpdateChildrenFromExcelUseCase } from 'src/application/use-cases/alert-child/update-children-from-excel.use-case';
import { CHILD_EXCEL_READER } from 'src/domain/constants/tokens';
import { XlsxChildExcelReader } from '../excel/child-excel.parser';
import { AlertChildService } from 'src/application/services/alert-child.service';
import { CommitteeScopeService } from 'src/application/services/committee-scope.service';
import { ContextModule } from 'src/common/contexts/context.module';
import { AuditModule } from './audit.module';

// UpdateChildrenFromExcelUseCase (Phase 3) targets ChildRepository +
// CommunityHallRepository + CommitteeRepository + ChildHistoryRepository +
// ImportErrorLogRepository — all exported by DatabaseModule via MongoModule.

@Module({
  imports: [ContextModule, AuthModule, DatabaseModule, AuditModule],
  controllers: [AlertChildController],
  providers: [
    {
      provide: CHILD_EXCEL_READER,
      useClass: XlsxChildExcelReader,
    },
    UpdateChildrenFromExcelUseCase,
    AlertChildService,
    CommitteeScopeService,
  ],
  exports: [CHILD_EXCEL_READER],
})
export class AlertChildModule {}
