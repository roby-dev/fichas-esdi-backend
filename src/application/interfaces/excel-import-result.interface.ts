import type { ImportErrorCode } from 'src/domain/entities/import-error-log.entity';
import type { Child } from 'src/domain/entities/child.entity';

export type ImportRejectionCode = ImportErrorCode | 'PROCESSING_ERROR';

export interface ExcelImportSummary {
  totalRows: number;
  saved: number;
  rejected: number;
  rejectedByCode: Partial<Record<ImportRejectionCode, number>>;
}

export interface ExcelImportResult {
  children: Child[];
  summary: ExcelImportSummary;
}
