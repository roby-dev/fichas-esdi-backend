import { CommunityHallService } from './community-hall.service';
import { CommitteeScopeService } from './committee-scope.service';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { CommitteeMembershipRepository } from 'src/domain/repositories/committee-membership.repository';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import { CommunityHall } from 'src/domain/entities/community-hall.entity';
import { Committee } from 'src/domain/entities/committee.entity';
import { CommitteeMembership } from 'src/domain/entities/committee-membership.entity';
import { NotFoundException } from 'src/domain/exceptions';

describe('CommunityHallService — committee-membership authorization', () => {
  const USER: string[] = ['user'];
  const ADMIN: string[] = ['admin'];
  const COMMITTEE_A = 'committee-A';
  const COMMITTEE_B = 'committee-B';

  const hallA = new CommunityHall('LOC-A', 'Hall A', COMMITTEE_A, 'hall-A');
  const hallB = new CommunityHall('LOC-B', 'Hall B', COMMITTEE_B, 'hall-B');
  const committees = [
    Committee.fromPrimitives({
      id: COMMITTEE_A,
      committeeId: 'C-001',
      name: 'Comité A',
    }),
    Committee.fromPrimitives({
      id: COMMITTEE_B,
      committeeId: 'C-002',
      name: 'Comité B',
    }),
  ];

  let service: CommunityHallService;
  let hallRepo: jest.Mocked<CommunityHallRepository>;

  beforeEach(() => {
    hallRepo = {
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) => [hallA, hallB].find((h) => h.id === id) ?? null,
        ),
      findAllByCommitteeRef: jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<CommunityHallRepository>;

    const committeeRepo = {
      findById: jest
        .fn()
        .mockImplementation(
          async (id: string) => committees.find((c) => c.id === id) ?? null,
        ),
    } as unknown as CommitteeRepository;

    const membershipRepo = {
      findAllByUserRef: jest
        .fn()
        .mockResolvedValue([
          CommitteeMembership.fromPrimitives({
            committeeRef: COMMITTEE_A,
            userRef: 'user-1',
          }),
        ]),
    } as unknown as CommitteeMembershipRepository;

    const userContext = {
      getUserId: jest.fn().mockReturnValue('user-1'),
    } as unknown as RequestUserContext;

    const scope = new CommitteeScopeService(
      userContext,
      hallRepo,
      committeeRepo,
      membershipRepo,
    );
    service = new CommunityHallService(hallRepo, committeeRepo, scope);
  });

  describe('findById', () => {
    it('returns a hall of the user committee', async () => {
      await expect(service.findById('hall-A', USER)).resolves.toMatchObject({
        id: 'hall-A',
      });
    });

    it('throws NotFoundException for a hall of another committee', async () => {
      await expect(service.findById('hall-B', USER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('lets an admin read any hall', async () => {
      await expect(service.findById('hall-B', ADMIN)).resolves.toMatchObject({
        id: 'hall-B',
      });
    });
  });

  describe('findAllByCommitteeRef', () => {
    it('lists halls of a committee the user belongs to', async () => {
      await service.findAllByCommitteeRef(COMMITTEE_A, USER, 10, 0);
      expect(hallRepo.findAllByCommitteeRef).toHaveBeenCalledWith(
        COMMITTEE_A,
        10,
        0,
      );
    });

    it('rejects listing halls of another committee', async () => {
      await expect(
        service.findAllByCommitteeRef(COMMITTEE_B, USER, 10, 0),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(hallRepo.findAllByCommitteeRef).not.toHaveBeenCalled();
    });

    it('lets an admin list halls of any committee', async () => {
      await service.findAllByCommitteeRef(COMMITTEE_B, ADMIN, 10, 0);
      expect(hallRepo.findAllByCommitteeRef).toHaveBeenCalledWith(
        COMMITTEE_B,
        10,
        0,
      );
    });
  });
});
