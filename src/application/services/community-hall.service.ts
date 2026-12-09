import { Inject, Injectable } from '@nestjs/common';
import {
  COMMITTEE_REPOSITORY,
  COMMUNITY_HALL_REPOSITORY,
} from 'src/domain/constants/tokens';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import { ConflictException, NotFoundException } from 'src/domain/exceptions';
import { CommunityHall } from 'src/domain/entities/community-hall.entity';
import { CommitteeScopeService } from './committee-scope.service';
import { CreateCommunityHallDto } from '../dtos/community-hall/create-community-hall.dto';
import { CommunityHallResponseDto } from '../dtos/community-hall/community-hall-response.dto';

@Injectable()
export class CommunityHallService {
  constructor(
    @Inject(COMMUNITY_HALL_REPOSITORY)
    private readonly repository: CommunityHallRepository,
    @Inject(COMMITTEE_REPOSITORY)
    private readonly committeeRepository: CommitteeRepository,
    private readonly scope: CommitteeScopeService,
  ) {}

  async create(dto: CreateCommunityHallDto): Promise<CommunityHallResponseDto> {
    const committee = await this.committeeRepository.findById(dto.committeeRef);
    if (!committee) {
      throw new NotFoundException(
        `No existe un comité con id ${dto.committeeRef}`,
      );
    }

    const existing = await this.repository.findByNameAndCommitteeRef(
      dto.name,
      dto.committeeRef,
    );
    if (existing) {
      throw new ConflictException(
        'Ya existe un local comunal con ese nombre en el mismo comité',
      );
    }

    const entity = CommunityHall.create(
      dto.localId,
      dto.name,
      dto.committeeRef,
      committee,
    );
    const saved = await this.repository.save(entity);
    return CommunityHallResponseDto.fromDomain(saved);
  }

  async findAll(limit = 10, offset = 0): Promise<CommunityHallResponseDto[]> {
    const halls = await this.repository.findAll(limit, offset);
    return halls.map(CommunityHallResponseDto.fromDomain);
  }

  async findById(
    id: string,
    roles: string[],
  ): Promise<CommunityHallResponseDto> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new NotFoundException(`No existe un local comunal con id ${id}`);
    }
    await this.scope.ensureCanAccessHall(id, roles);
    return CommunityHallResponseDto.fromDomain(entity);
  }

  async findAllByCommitteeRef(
    committeeRef: string,
    roles: string[],
    limit = 10,
    offset = 0,
  ): Promise<CommunityHallResponseDto[]> {
    await this.scope.ensureCanAccessCommittee(committeeRef, roles);
    const committee = await this.committeeRepository.findById(committeeRef);
    if (!committee) {
      throw new NotFoundException(
        `No existe un comité con id ${committeeRef}`,
      );
    }
    const halls = await this.repository.findAllByCommitteeRef(
      committeeRef,
      limit,
      offset,
    );
    return halls.map(CommunityHallResponseDto.fromDomain);
  }
}
