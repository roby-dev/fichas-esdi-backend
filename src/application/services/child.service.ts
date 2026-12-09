import { Inject, Injectable } from '@nestjs/common';
import { ConflictException, NotFoundException } from 'src/domain/exceptions';
import {
  CHILD_REPOSITORY,
  COMMITTEE_REPOSITORY,
  COMMUNITY_HALL_REPOSITORY,
  USER_REPOSITORY,
} from 'src/domain/constants/tokens';
import { normalizeDni } from 'src/common/utils/dni';
import type { ChildRepository } from 'src/domain/repositories/child.repository';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { UserRepository } from 'src/domain/repositories/user.repository';
import type { CommunityHall } from 'src/domain/entities/community-hall.entity';
import { Child } from 'src/domain/entities/child.entity';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import { CreateChildDto } from '../dtos/child/create-child.dto';
import { UpdateChildDto } from '../dtos/child/update-child.dto';
import { ChildResponseDto } from '../dtos/child/child-response.dto';
import { UserResponseDto } from '../dtos/user/user-response.dto';
import { UserWithChildrenDto } from '../dtos/child/user-with-children.dto';
import { AuditService } from './audit.service';
import { CommitteeScopeService } from './committee-scope.service';

const CHILD_ENTITY_TYPE = 'Child';

@Injectable()
export class ChildService {
  constructor(
    @Inject(CHILD_REPOSITORY)
    private readonly childRepository: ChildRepository,
    @Inject(COMMUNITY_HALL_REPOSITORY)
    private readonly hallRepository: CommunityHallRepository,
    @Inject(COMMITTEE_REPOSITORY)
    private readonly committeeRepository: CommitteeRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    private readonly userContext: RequestUserContext,
    private readonly auditService: AuditService,
    private readonly scope: CommitteeScopeService,
  ) {}

  /**
   * Resolve the denormalized hall/committee descriptors stored on every child.
   * Form children have no managementCommitteCode of their own — they reach a
   * committee through communityHallId -> hall.committeeRef -> committee. We
   * snapshot those values so children can be filtered by committee code without
   * a join and share the Excel-imported shape.
   */
  private async resolveDerivedFields(hall: CommunityHall): Promise<{
    communityHallName?: string;
    managementCommitteCode?: string;
    managementCommitteName?: string;
  }> {
    const committee = await this.committeeRepository.findById(hall.committeeRef);
    return {
      communityHallName: hall.name,
      managementCommitteCode: committee?.committeeId,
      managementCommitteName: committee?.name,
    };
  }

  async create(
    dto: CreateChildDto,
    roles: string[],
  ): Promise<ChildResponseDto> {
    const hall = await this.hallRepository.findById(dto.communityHallId);
    if (!hall) {
      throw new NotFoundException(
        `No existe un local comunal con Id ${dto.communityHallId}`,
      );
    }
    await this.scope.ensureCanAccessHall(dto.communityHallId, roles);

    // Global DNI check — a child's DNI is unique across all halls
    const normalizedDni = normalizeDni(dto.documentNumber) ?? dto.documentNumber;
    const existing =
      await this.childRepository.findByDocumentNumber(normalizedDni);
    if (existing) {
      throw new ConflictException(
        `Ya existe un niño registrado con el DNI ${normalizedDni}`,
      );
    }

    const userId = this.userContext.getUserId();
    const derived = await this.resolveDerivedFields(hall);
    // Child.create already sets fullName = firstName + lastName and
    // birthdayImported / admissionDateImported = null (form-originated child).
    // `derived` denormalizes the hall name + committee code/name so form
    // children can be queried by committee code like Excel-imported ones.
    const child = Child.create(
      normalizedDni,
      dto.firstName,
      dto.lastName,
      new Date(dto.birthday),
      new Date(dto.admissionDate),
      dto.communityHallId,
      userId,
      hall,
      derived,
    );
    const saved = await this.childRepository.save(child);

    await this.auditService.record({
      action: 'child.create',
      entityType: CHILD_ENTITY_TYPE,
      entityId: saved.id!,
      before: null,
      after: saved.toPrimitives(),
    });

    return ChildResponseDto.fromDomain(saved);
  }

  async update(
    id: string,
    dto: UpdateChildDto,
    roles: string[],
  ): Promise<ChildResponseDto> {
    const existing = await this.childRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`No se encontró un niño con el ID ${id}`);
    }
    await this.scope.ensureCanAccessChild(existing, roles);

    const before = existing.toPrimitives();

    // The local comunal can change on edit, which can move the child to a
    // different committee. Re-resolve the hall and re-derive the committee
    // descriptors so the denormalized fields never drift out of sync.
    const hall = await this.hallRepository.findById(dto.communityHallId);
    if (!hall) {
      throw new NotFoundException(
        `No existe un local comunal con Id ${dto.communityHallId}`,
      );
    }
    await this.scope.ensureCanAccessHall(dto.communityHallId, roles);
    const derived = await this.resolveDerivedFields(hall);

    const fullName = `${dto.firstName.trim()} ${dto.lastName.trim()}`.trim();
    const updated = Child.fromPrimitives({
      id,
      documentNumber: dto.documentNumber,
      firstName: dto.firstName,
      lastName: dto.lastName,
      fullName,
      birthday: dto.birthday,
      admissionDate: dto.admissionDate,
      communityHallId: dto.communityHallId,
      communityHallName: derived.communityHallName,
      managementCommitteCode: derived.managementCommitteCode,
      managementCommitteName: derived.managementCommitteName,
    });
    const result = await this.childRepository.update(updated);

    await this.auditService.record({
      action: 'child.update',
      entityType: CHILD_ENTITY_TYPE,
      entityId: id,
      before,
      after: result.toPrimitives(),
    });

    return ChildResponseDto.fromDomain(result);
  }

  async delete(id: string, roles: string[]): Promise<void> {
    const exists = await this.childRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`No se encontró un niño con el ID ${id}`);
    }
    await this.scope.ensureCanAccessChild(exists, roles);

    const before = exists.toPrimitives();
    await this.childRepository.delete(id);

    await this.auditService.record({
      action: 'child.delete',
      entityType: CHILD_ENTITY_TYPE,
      entityId: id,
      before,
      after: null,
    });
  }

  async findById(id: string, roles: string[]): Promise<ChildResponseDto> {
    const child = await this.childRepository.findById(id);
    if (!child) {
      throw new NotFoundException(`No se encontró un niño con el ID ${id}`);
    }
    await this.scope.ensureCanAccessChild(child, roles);
    return ChildResponseDto.fromDomain(child);
  }

  async findAllByCurrentUser(
    roles: string[],
    limit = 10,
    offset = 0,
  ): Promise<ChildResponseDto[]> {
    const committeeIds = await this.scope.getAccessibleCommitteeIds(roles);
    if (committeeIds === null) {
      const all = await this.childRepository.findAll(limit, offset);
      return all.map(ChildResponseDto.fromDomain);
    }

    const groups = await Promise.all(
      committeeIds.map((id) => this.childRepository.findAllByCommittee(id)),
    );
    const unique = new Map(groups.flat().map((child) => [child.id, child]));
    return [...unique.values()]
      .slice(offset, offset + limit)
      .map(ChildResponseDto.fromDomain);
  }

  async findAllByCommittee(
    committeeId: string,
    roles: string[],
  ): Promise<ChildResponseDto[]> {
    await this.scope.ensureCanAccessCommittee(committeeId, roles);
    const children = await this.childRepository.findAllByCommittee(committeeId);
    return children.map(ChildResponseDto.fromDomain);
  }

  async findAllGroupedByUser(): Promise<UserWithChildrenDto[]> {
    const [groups, users] = await Promise.all([
      this.childRepository.findAllGroupedByUser(),
      this.userRepository.findAll(1000, 0),
    ]);

    const userMap = new Map(users.map((u) => [u.id!, u]));

    return groups
      .filter((g) => userMap.has(g.userId))
      .map((g) => ({
        user: UserResponseDto.fromDomain(userMap.get(g.userId)!),
        children: g.children.map(ChildResponseDto.fromDomain),
      }));
  }
}
