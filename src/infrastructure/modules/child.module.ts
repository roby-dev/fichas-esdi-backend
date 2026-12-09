import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ChildController } from '../controllers/child.controller';
import { ChildService } from 'src/application/services/child.service';
import { CommitteeScopeService } from 'src/application/services/committee-scope.service';
import { AuthModule } from './auth.module';
import { ContextModule } from 'src/common/contexts/context.module';
import { AuditModule } from './audit.module';
import { ChildAlertSignalService } from 'src/application/services/child-alert-signal.service';
import { UpdateChildrenFromExcelUseCase } from 'src/application/use-cases/child/update-children-from-excel.use-case';
import { CHILD_EXCEL_READER } from 'src/domain/constants/tokens';
import { XlsxChildExcelReader } from '../excel/child-excel.parser';

@Module({
  imports: [ContextModule, AuthModule, DatabaseModule, AuditModule],
  controllers: [ChildController],
  providers: [
    ChildService,
    ChildAlertSignalService,
    UpdateChildrenFromExcelUseCase,
    CommitteeScopeService,
    {
      provide: CHILD_EXCEL_READER,
      useClass: XlsxChildExcelReader,
    },
  ],
})
export class ChildModule {}
