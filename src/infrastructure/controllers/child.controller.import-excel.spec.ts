import { NotFoundException } from '@nestjs/common';
import { ChildController } from './child.controller';
import { ChildService } from 'src/application/services/child.service';
import { ChildAlertSignalService } from 'src/application/services/child-alert-signal.service';
import { CommitteeScopeService } from 'src/application/services/committee-scope.service';
import { UpdateChildrenFromExcelUseCase } from 'src/application/use-cases/child/update-children-from-excel.use-case';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('ChildController — Excel import scope', () => {
  const file = {
    mimetype: XLSX_MIME,
    originalname: 'children.xlsx',
  } as Express.Multer.File;

  const build = () => {
    const useCase = {
      execute: jest.fn().mockResolvedValue({
        children: [],
        summary: { totalRows: 0, saved: 0, rejected: 0, rejectedByCode: {} },
      }),
    };
    const scope = {
      ensureCanAccessCommitteeCode: jest.fn().mockResolvedValue(undefined),
    };
    const controller = new ChildController(
      {} as ChildService,
      {} as ChildAlertSignalService,
      useCase as unknown as UpdateChildrenFromExcelUseCase,
      scope as unknown as CommitteeScopeService,
    );
    return { controller, useCase, scope };
  };

  it('checks access to the committee being imported before processing the file', async () => {
    const { controller, useCase, scope } = build();

    await controller.importExcel({ committeeId: '315' }, file, ['user']);

    expect(scope.ensureCanAccessCommitteeCode).toHaveBeenCalledWith('315', [
      'user',
    ]);
    expect(useCase.execute).toHaveBeenCalledWith(file, '315');
  });

  it('returns the import summary next to the existing ok, message and data fields', async () => {
    const { controller, useCase } = build();
    const summary = {
      totalRows: 3,
      saved: 2,
      rejected: 1,
      rejectedByCode: { HALL_COMMITTEE_MISMATCH: 1 },
    };
    useCase.execute.mockResolvedValue({ children: [], summary });

    const response = await controller.importExcel(
      { committeeId: '315' },
      file,
      ['user'],
    );

    expect(response).toEqual({
      ok: true,
      message: 'Niños actualizados correctamente',
      data: [],
      summary,
    });
  });

  it('rejects a committee the user does not belong to and never reads the file', async () => {
    const { controller, useCase, scope } = build();
    scope.ensureCanAccessCommitteeCode.mockRejectedValue(
      new NotFoundException('No existe un comité con código 999'),
    );

    await expect(
      controller.importExcel({ committeeId: '999' }, file, ['user']),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(useCase.execute).not.toHaveBeenCalled();
  });

  it('keeps rejecting a missing file with 400', async () => {
    const { controller, useCase } = build();

    await expect(
      controller.importExcel(
        { committeeId: '315' },
        undefined as unknown as Express.Multer.File,
        ['user'],
      ),
    ).rejects.toThrow('File is required.');

    expect(useCase.execute).not.toHaveBeenCalled();
  });
});
