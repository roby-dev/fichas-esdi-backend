import { ChildService } from './child.service';
import { CommitteeScopeService } from './committee-scope.service';
import type { ChildRepository } from 'src/domain/repositories/child.repository';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { CommitteeMembershipRepository } from 'src/domain/repositories/committee-membership.repository';
import type { UserRepository } from 'src/domain/repositories/user.repository';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import { Child } from 'src/domain/entities/child.entity';
import { CommunityHall } from 'src/domain/entities/community-hall.entity';
import { Committee } from 'src/domain/entities/committee.entity';
import { CommitteeMembership } from 'src/domain/entities/committee-membership.entity';
import { NotFoundException } from 'src/domain/exceptions';
import { CreateChildDto } from '../dtos/child/create-child.dto';
import { UpdateChildDto } from '../dtos/child/update-child.dto';
import { AuditService } from './audit.service';

describe('ChildService — committee-membership authorization', () => {
  const USER_ID = 'user-1';
  const USER: string[] = ['user'];
  const ADMIN: string[] = ['admin'];

  const COMMITTEE_A = 'committee-A';
  const COMMITTEE_B = 'committee-B';
  const HALL_A = 'hall-A';
  const HALL_B = 'hall-B';

  const hallA = new CommunityHall('LOC-A', 'Hall A', COMMITTEE_A, HALL_A);
  const hallB = new CommunityHall('LOC-B', 'Hall B', COMMITTEE_B, HALL_B);
  const committeeA = Committee.fromPrimitives({
    id: COMMITTEE_A,
    committeeId: 'C-001',
    name: 'Comité A',
  });
  const committeeB = Committee.fromPrimitives({
    id: COMMITTEE_B,
    committeeId: 'C-002',
    name: 'Comité B',
  });

  const buildChild = (
    id: string,
    overrides: Partial<Parameters<typeof Child.fromPrimitives>[0]> = {},
  ) =>
    Child.fromPrimitives({
      id,
      documentNumber: '12345678',
      firstName: 'JUAN',
      lastName: 'PEREZ',
      birthday: new Date('2021-03-15'),
      admissionDate: new Date('2025-08-01'),
      communityHallId: HALL_A,
      userId: 'someone-else',
      ...overrides,
    });

  const childInA = buildChild('child-A');
  const childInB = buildChild('child-B', { communityHallId: HALL_B });
  const importedInA = buildChild('child-imp-A', {
    communityHallId: null,
    managementCommitteCode: 'C-001',
  });
  const importedInB = buildChild('child-imp-B', {
    communityHallId: null,
    managementCommitteCode: 'C-002',
  });
  const orphan = buildChild('child-orphan', { communityHallId: null });

  const extraInA = buildChild('child-A2');
  const children = [childInA, childInB, importedInA, importedInB, orphan];

  const updateDto = (communityHallId: string): UpdateChildDto => ({
    documentNumber: '12345678',
    firstName: 'JUAN',
    lastName: 'PEREZ',
    birthday: new Date('2021-03-15'),
    admissionDate: new Date('2025-08-01'),
    communityHallId,
  });

  const createDto = (communityHallId: string): CreateChildDto => ({
    documentNumber: '87654321',
    firstName: 'ANA',
    lastName: 'LOPEZ',
    birthday: '2021-03-15',
    admissionDate: '2025-08-01',
    communityHallId,
  });

  let service: ChildService;
  let childRepo: jest.Mocked<ChildRepository>;
  let hallRepo: jest.Mocked<CommunityHallRepository>;
  let committeeRepo: jest.Mocked<CommitteeRepository>;
  let membershipRepo: jest.Mocked<CommitteeMembershipRepository>;
  let auditService: jest.Mocked<AuditService>;

  const build = (memberOf: string[]) => {
    childRepo = {
      save: jest.fn().mockImplementation(async (c: Child) => c),
      update: jest.fn().mockImplementation(async (c: Child) => c),
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) => children.find((c) => c.id === id) ?? null,
        ),
      findByDocumentNumber: jest.fn().mockResolvedValue(null),
      findAllByCommittee: jest
        .fn()
        .mockImplementation(async (committeeId: string) =>
          committeeId === COMMITTEE_A ? [childInA, extraInA] : [childInB],
        ),
      findAll: jest.fn().mockResolvedValue(children),
      delete: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ChildRepository>;

    hallRepo = {
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) => [hallA, hallB].find((h) => h.id === id) ?? null,
        ),
    } as unknown as jest.Mocked<CommunityHallRepository>;

    committeeRepo = {
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) =>
            [committeeA, committeeB].find((c) => c.id === id) ?? null,
        ),
      findByCommitteeId: jest
        .fn()
        .mockImplementation(
          async (code: string) =>
            [committeeA, committeeB].find((c) => c.committeeId === code) ??
            null,
        ),
    } as unknown as jest.Mocked<CommitteeRepository>;

    membershipRepo = {
      findAllByUserRef: jest
        .fn()
        .mockResolvedValue(
          memberOf.map((committeeRef) =>
            CommitteeMembership.fromPrimitives({
              committeeRef,
              userRef: USER_ID,
            }),
          ),
        ),
    } as unknown as jest.Mocked<CommitteeMembershipRepository>;

    const userContext = {
      getUserId: jest.fn().mockReturnValue(USER_ID),
    } as unknown as RequestUserContext;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    const scope = new CommitteeScopeService(
      userContext,
      hallRepo,
      committeeRepo,
      membershipRepo,
    );

    service = new ChildService(
      childRepo,
      hallRepo,
      committeeRepo,
      {} as unknown as UserRepository,
      userContext,
      auditService,
      scope,
    );
  };

  describe('findById', () => {
    beforeEach(() => build([COMMITTEE_A]));

    it('returns a child of the user committee even if another user created it', async () => {
      await expect(service.findById('child-A', USER)).resolves.toMatchObject({
        id: 'child-A',
      });
    });

    it('returns an imported child (no hall) matched by committee code', async () => {
      await expect(
        service.findById('child-imp-A', USER),
      ).resolves.toMatchObject({ id: 'child-imp-A' });
    });

    it.each(['child-B', 'child-imp-B', 'child-orphan'])(
      'throws NotFoundException for out-of-scope child %s',
      async (id) => {
        await expect(service.findById(id, USER)).rejects.toBeInstanceOf(
          NotFoundException,
        );
      },
    );

    it('lets an admin read a child of any committee', async () => {
      await expect(service.findById('child-B', ADMIN)).resolves.toMatchObject({
        id: 'child-B',
      });
      expect(membershipRepo.findAllByUserRef).not.toHaveBeenCalled();
    });

    it('denies a user with no memberships', async () => {
      build([]);
      await expect(service.findById('child-A', USER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('does not apply the AT-only gate: a plain "user" role is resolved through memberships', async () => {
      await service.findById('child-A', ['user']);
      expect(membershipRepo.findAllByUserRef).toHaveBeenCalledWith(
        USER_ID,
        expect.any(Number),
        0,
      );
    });
  });

  describe('update', () => {
    beforeEach(() => build([COMMITTEE_A]));

    it('updates an in-scope child within the same committee', async () => {
      await service.update('child-A', updateDto(HALL_A), USER);
      expect(childRepo.update).toHaveBeenCalledTimes(1);
      expect(auditService.record).toHaveBeenCalledTimes(1);
    });

    it('rejects updating a child that belongs to another committee', async () => {
      await expect(
        service.update('child-B', updateDto(HALL_B), USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(childRepo.update).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('rejects moving an in-scope child to a hall outside the user committees', async () => {
      await expect(
        service.update('child-A', updateDto(HALL_B), USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(childRepo.update).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('lets an admin move a child to any hall', async () => {
      await service.update('child-A', updateDto(HALL_B), ADMIN);
      expect(childRepo.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    beforeEach(() => build([COMMITTEE_A]));

    it('deletes an in-scope child and audits it', async () => {
      await service.delete('child-A', USER);
      expect(childRepo.delete).toHaveBeenCalledWith('child-A');
      expect(auditService.record).toHaveBeenCalledTimes(1);
    });

    it('rejects deleting a child of another committee', async () => {
      await expect(service.delete('child-B', USER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(childRepo.delete).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('lets an admin delete a child of any committee', async () => {
      await service.delete('child-B', ADMIN);
      expect(childRepo.delete).toHaveBeenCalledWith('child-B');
    });
  });

  describe('create', () => {
    beforeEach(() => build([COMMITTEE_A]));

    it('creates a child in a hall of the user committee', async () => {
      await service.create(createDto(HALL_A), USER);
      expect(childRepo.save).toHaveBeenCalledTimes(1);
    });

    it('rejects creating a child in a hall outside the user committees', async () => {
      await expect(
        service.create(createDto(HALL_B), USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(childRepo.save).not.toHaveBeenCalled();
    });

    it('lets an admin create a child in any hall', async () => {
      await service.create(createDto(HALL_B), ADMIN);
      expect(childRepo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('findAllByCommittee', () => {
    beforeEach(() => build([COMMITTEE_A]));

    it('lists children of a committee the user belongs to', async () => {
      await service.findAllByCommittee(COMMITTEE_A, USER);
      expect(childRepo.findAllByCommittee).toHaveBeenCalledWith(COMMITTEE_A);
    });

    it('rejects listing children of a committee the user does not belong to', async () => {
      await expect(
        service.findAllByCommittee(COMMITTEE_B, USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(childRepo.findAllByCommittee).not.toHaveBeenCalled();
    });

    it('lets an admin list any committee', async () => {
      await service.findAllByCommittee(COMMITTEE_B, ADMIN);
      expect(childRepo.findAllByCommittee).toHaveBeenCalledWith(COMMITTEE_B);
    });
  });

  describe('findAllByCurrentUser', () => {
    it('lists children of every committee the user belongs to, regardless of who created them', async () => {
      build([COMMITTEE_A]);

      const result = await service.findAllByCurrentUser(USER, 100, 0);

      expect(result.map((c) => c.id)).toEqual(['child-A', 'child-A2']);
      expect(childRepo.findAllByCommittee).toHaveBeenCalledWith(COMMITTEE_A);
      expect(childRepo.findAllByCommittee).not.toHaveBeenCalledWith(COMMITTEE_B);
    });

    it('merges several committees without duplicates', async () => {
      build([COMMITTEE_A, COMMITTEE_B, COMMITTEE_A]);

      const result = await service.findAllByCurrentUser(USER, 100, 0);

      expect(result.map((c) => c.id).sort()).toEqual([
        'child-A',
        'child-A2',
        'child-B',
      ]);
    });

    it('applies limit and offset over the merged list', async () => {
      build([COMMITTEE_A, COMMITTEE_B]);

      const result = await service.findAllByCurrentUser(USER, 1, 1);

      expect(result).toHaveLength(1);
    });

    it('returns nothing for a user without committees', async () => {
      build([]);

      expect(await service.findAllByCurrentUser(USER, 100, 0)).toEqual([]);
      expect(childRepo.findAllByCommittee).not.toHaveBeenCalled();
    });

    it('lets an admin list every child with the repository pagination', async () => {
      build([]);

      await service.findAllByCurrentUser(ADMIN, 20, 40);

      expect(childRepo.findAll).toHaveBeenCalledWith(20, 40);
    });
  });
});
