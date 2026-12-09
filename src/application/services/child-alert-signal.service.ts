import { Inject, Injectable } from '@nestjs/common';
import { CHILD_REPOSITORY } from 'src/domain/constants/tokens';
import { CommitteeScopeService } from './committee-scope.service';
import type { ChildRepository } from 'src/domain/repositories/child.repository';
import { ChildAlertSignalResponseDto } from '../dtos/child/child-alert-signal-response.dto';

/**
 * Serves the alert-signals views at /children/alert-signals. Reads from the
 * unified `children` collection and maps each child to ChildAlertSignalResponseDto.
 *
 * Both Excel-imported and form children carry a denormalized
 * managementCommitteCode, so a committee filter returns the full roster.
 */
@Injectable()
export class ChildAlertSignalService {
  constructor(
    @Inject(CHILD_REPOSITORY)
    private readonly childRepository: ChildRepository,
    private readonly scope: CommitteeScopeService,
  ) {}

  async findAllByCurrentUser(roles: string[]): Promise<ChildAlertSignalResponseDto[]> {
    const codes = await this.scope.getAccessibleCommitteeCodes(roles);
    if (codes === null) {
      const all = await this.childRepository.findAllUnpaginated();
      return all.map(ChildAlertSignalResponseDto.fromChild);
    }
    const groups = await Promise.all(
      codes.map((code) =>
        this.childRepository.findAllByManagementCommitteCode(code),
      ),
    );
    return groups.flat().map(ChildAlertSignalResponseDto.fromChild);
  }

  async findAllByCurrentUserAndCommitteeCode(
    committeeCode: string,
    roles: string[],
  ): Promise<ChildAlertSignalResponseDto[]> {
    await this.scope.ensureCanAccessCommitteeCode(committeeCode, roles);
    const children =
      await this.childRepository.findAllByManagementCommitteCode(committeeCode);
    return children.map(ChildAlertSignalResponseDto.fromChild);
  }
}
