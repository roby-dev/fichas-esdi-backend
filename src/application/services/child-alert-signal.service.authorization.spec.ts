import { ChildAlertSignalService } from './child-alert-signal.service';
import { CommitteeScopeService } from './committee-scope.service';
import type { ChildRepository } from 'src/domain/repositories/child.repository';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { CommitteeMembershipRepository } from 'src/domain/repositories/committee-membership.repository';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import { Child } from 'src/domain/entities/child.entity';
import { Committee } from 'src/domain/entities/committee.entity';
import { CommitteeMembership } from 'src/domain/entities/committee-membership.entity';
import { NotFoundException } from 'src/domain/exceptions';

describe('ChildAlertSignalService — committee-membership authorization', () => {
  const USER: string[] = ['user'];
  const ADMIN: string[] = ['admin'];

  const committees = [
    Committee.fromPrimitives({
      id: 'committee-A',
      committeeId: 'C-001',
      name: 'Comité A',
    }),
    Committee.fromPrimitives({
      id: 'committee-B',
      committeeId: 'C-002',
      name: 'Comité B',
    }),
  ];

  const buildChild = (id: string, code: string) =>
    Child.fromPrimitives({
      id,
      documentNumber: id,
      firstName: 'ANA',
      lastName: 'LOPEZ',
      birthday: new Date('2021-03-15'),
      admissionDate: new Date('2025-08-01'),
      managementCommitteCode: code,
    });

  const childA = buildChild('child-A', 'C-001');
  const childB = buildChild('child-B', 'C-002');

  let service: ChildAlertSignalService;
  let childRepo: jest.Mocked<ChildRepository>;

  const build = (memberOf: string[]) => {
    childRepo = {
      findAllUnpaginated: jest.fn().mockResolvedValue([childA, childB]),
      findAllByManagementCommitteCode: jest
        .fn()
        .mockImplementation(async (code: string) =>
          [childA, childB].filter((c) => c.managementCommitteCode === code),
        ),
    } as unknown as jest.Mocked<ChildRepository>;

    const committeeRepo = {
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) => committees.find((c) => c.id === id) ?? null,
        ),
      findByCommitteeId: jest
        .fn()
        .mockImplementation(
          async (code: string) =>
            committees.find((c) => c.committeeId === code) ?? null,
        ),
    } as unknown as CommitteeRepository;

    const membershipRepo = {
      findAllByUserRef: jest
        .fn()
        .mockResolvedValue(
          memberOf.map((committeeRef) =>
            CommitteeMembership.fromPrimitives({
              committeeRef,
              userRef: 'user-1',
            }),
          ),
        ),
    } as unknown as CommitteeMembershipRepository;

    const userContext = {
      getUserId: jest.fn().mockReturnValue('user-1'),
    } as unknown as RequestUserContext;

    const scope = new CommitteeScopeService(
      userContext,
      {} as unknown as CommunityHallRepository,
      committeeRepo,
      membershipRepo,
    );
    service = new ChildAlertSignalService(childRepo, scope);
  };

  describe('findAllByCurrentUser', () => {
    beforeEach(() => build(['committee-A']));

    it('returns only children of the user committees', async () => {
      const result = await service.findAllByCurrentUser(USER);
      expect(result.map((c) => c.documentNumber)).toEqual(['child-A']);
      expect(childRepo.findAllUnpaginated).not.toHaveBeenCalled();
    });

    it('returns nothing for a user without memberships', async () => {
      build([]);
      await expect(service.findAllByCurrentUser(USER)).resolves.toEqual([]);
    });

    it('returns every child to an admin', async () => {
      const result = await service.findAllByCurrentUser(ADMIN);
      expect(result).toHaveLength(2);
    });
  });

  describe('findAllByCurrentUserAndCommitteeCode', () => {
    beforeEach(() => build(['committee-A']));

    it('returns children for a committee code the user belongs to', async () => {
      const result = await service.findAllByCurrentUserAndCommitteeCode(
        'C-001',
        USER,
      );
      expect(result.map((c) => c.documentNumber)).toEqual(['child-A']);
    });

    it('rejects a committee code the user does not belong to', async () => {
      await expect(
        service.findAllByCurrentUserAndCommitteeCode('C-002', USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(childRepo.findAllByManagementCommitteCode).not.toHaveBeenCalled();
    });

    it('rejects an unknown committee code for a non-admin', async () => {
      await expect(
        service.findAllByCurrentUserAndCommitteeCode('C-999', USER),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lets an admin query any committee code', async () => {
      const result = await service.findAllByCurrentUserAndCommitteeCode(
        'C-002',
        ADMIN,
      );
      expect(result.map((c) => c.documentNumber)).toEqual(['child-B']);
    });

    it('keeps returning an empty list to an admin for an unknown code', async () => {
      await expect(
        service.findAllByCurrentUserAndCommitteeCode('C-999', ADMIN),
      ).resolves.toEqual([]);
    });
  });
});
