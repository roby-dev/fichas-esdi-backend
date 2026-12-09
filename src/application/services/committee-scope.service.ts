import { Inject, Injectable } from '@nestjs/common';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import {
  COMMITTEE_MEMBERSHIP_REPOSITORY,
  COMMITTEE_REPOSITORY,
  COMMUNITY_HALL_REPOSITORY,
} from 'src/domain/constants/tokens';
import { Child } from 'src/domain/entities/child.entity';
import { NotFoundException } from 'src/domain/exceptions';
import type { CommitteeMembershipRepository } from 'src/domain/repositories/committee-membership.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';

const MEMBERSHIPS_PAGE_SIZE = 1000;

/**
 * Restringe el acceso a niños, locales y comités a los comités de los que el usuario es miembro.
 */
@Injectable()
export class CommitteeScopeService {
  constructor(
    private readonly userContext: RequestUserContext,
    @Inject(COMMUNITY_HALL_REPOSITORY)
    private readonly hallRepository: CommunityHallRepository,
    @Inject(COMMITTEE_REPOSITORY)
    private readonly committeeRepository: CommitteeRepository,
    @Inject(COMMITTEE_MEMBERSHIP_REPOSITORY)
    private readonly membershipRepository: CommitteeMembershipRepository,
  ) {}

  /**
   * Verifica que el niño pertenezca a un comité del usuario o que este sea administrador.
   */
  async ensureCanAccessChild(child: Child, roles: string[]): Promise<void> {
    if (roles.includes('admin')) return;

    const committeeRef = await this.resolveChildCommitteeRef(child);
    const assigned = await this.getAssignedCommitteeIds();
    if (!committeeRef || !assigned.includes(committeeRef)) {
      throw new NotFoundException(`No se encontró un niño con el ID ${child.id}`);
    }
  }

  /**
   * Verifica que el local pertenezca a un comité del usuario o que este sea administrador.
   */
  async ensureCanAccessHall(hallId: string, roles: string[]): Promise<void> {
    if (roles.includes('admin')) return;

    const hall = await this.hallRepository.findById(hallId);
    const assigned = await this.getAssignedCommitteeIds();
    if (!hall || !assigned.includes(hall.committeeRef)) {
      throw new NotFoundException(`No existe un local comunal con Id ${hallId}`);
    }
  }

  /**
   * Verifica que el comité sea uno de los del usuario o que este sea administrador.
   */
  async ensureCanAccessCommittee(
    committeeId: string,
    roles: string[],
  ): Promise<void> {
    if (roles.includes('admin')) return;

    const assigned = await this.getAssignedCommitteeIds();
    if (!assigned.includes(committeeId)) {
      throw new NotFoundException(`No existe un comité con Id ${committeeId}`);
    }
  }

  /**
   * Verifica que el código de comité corresponda a un comité del usuario o que este sea administrador.
   */
  async ensureCanAccessCommitteeCode(
    committeeCode: string,
    roles: string[],
  ): Promise<void> {
    if (roles.includes('admin')) return;

    const committee =
      await this.committeeRepository.findByCommitteeId(committeeCode);
    if (!committee?.id) {
      throw new NotFoundException(
        `No existe un comité con código ${committeeCode}`,
      );
    }
    await this.ensureCanAccessCommittee(committee.id, roles);
  }

  /**
   * Devuelve los ids de los comités del usuario, o null si es administrador y puede ver todos.
   */
  async getAccessibleCommitteeIds(roles: string[]): Promise<string[] | null> {
    if (roles.includes('admin')) return null;

    return [...new Set(await this.getAssignedCommitteeIds())];
  }

  /**
   * Devuelve los códigos de los comités del usuario, o null si es administrador y puede ver todos.
   */
  async getAccessibleCommitteeCodes(roles: string[]): Promise<string[] | null> {
    if (roles.includes('admin')) return null;

    const assigned = await this.getAssignedCommitteeIds();
    const committees = await Promise.all(
      assigned.map((id) => this.committeeRepository.findById(id)),
    );
    return committees.flatMap((committee) =>
      committee ? [committee.committeeId] : [],
    );
  }

  private async resolveChildCommitteeRef(
    child: Child,
  ): Promise<string | undefined> {
    if (child.communityHallId) {
      const hall = await this.hallRepository.findById(child.communityHallId);
      if (hall) return hall.committeeRef;
    }
    if (child.managementCommitteCode) {
      const committee = await this.committeeRepository.findByCommitteeId(
        child.managementCommitteCode,
      );
      return committee?.id;
    }
    return undefined;
  }

  private async getAssignedCommitteeIds(): Promise<string[]> {
    const memberships = await this.membershipRepository.findAllByUserRef(
      this.userContext.getUserId(),
      MEMBERSHIPS_PAGE_SIZE,
      0,
    );
    return memberships.map((membership) => membership.committeeRef);
  }
}
