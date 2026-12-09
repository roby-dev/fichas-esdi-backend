import { Inject, Injectable } from '@nestjs/common';
import { CHILD_REPOSITORY } from 'src/domain/constants/tokens';
import { CommitteeScopeService } from './committee-scope.service';
import type { ChildRepository } from 'src/domain/repositories/child.repository';
import { AlertChildResponseDto } from '../dtos/alert-child/alert-child-response.dto';

/**
 * Serves the alert-signals views. Reads from the unified `children` collection
 * (not the frozen `alert_children`) and maps to the legacy AlertChildResponseDto
 * shape so the frontend keeps consuming /alert-child without changes.
 *
 * Both Excel-imported and form children carry a denormalized
 * managementCommitteCode, so a committee filter returns the full roster.
 */
@Injectable()
export class AlertChildService {
  constructor(
    @Inject(CHILD_REPOSITORY)
    private readonly childRepository: ChildRepository,
    private readonly scope: CommitteeScopeService,
  ) {}

  async findAllByCurrentUser(roles: string[]): Promise<AlertChildResponseDto[]> {
    const codes = await this.scope.getAccessibleCommitteeCodes(roles);
    if (codes === null) {
      const all = await this.childRepository.findAllUnpaginated();
      return all.map(AlertChildResponseDto.fromChild);
    }
    const groups = await Promise.all(
      codes.map((code) =>
        this.childRepository.findAllByManagementCommitteCode(code),
      ),
    );
    return groups.flat().map(AlertChildResponseDto.fromChild);
  }

  async findAllByCurrentUserAndCommitteeCode(
    committeeCode: string,
    roles: string[],
  ): Promise<AlertChildResponseDto[]> {
    await this.scope.ensureCanAccessCommitteeCode(committeeCode, roles);
    const children =
      await this.childRepository.findAllByManagementCommitteCode(committeeCode);
    return children.map(AlertChildResponseDto.fromChild);
  }
}
