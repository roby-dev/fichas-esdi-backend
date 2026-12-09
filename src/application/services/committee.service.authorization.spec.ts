import { CommitteeService } from './committee.service';
import { CommitteeScopeService } from './committee-scope.service';
import type { CommunityHallRepository } from 'src/domain/repositories/community-hall.repository';
import type { CommitteeRepository } from 'src/domain/repositories/committee.repository';
import type { CommitteeMembershipRepository } from 'src/domain/repositories/committee-membership.repository';
import { RequestUserContext } from 'src/common/contexts/user-context.service';
import { Committee } from 'src/domain/entities/committee.entity';
import { CommitteeMembership } from 'src/domain/entities/committee-membership.entity';
import { NotFoundException } from 'src/domain/exceptions';

describe('CommitteeService.findById — committee-membership authorization', () => {
  const USER: string[] = ['user'];
  const ADMIN: string[] = ['admin'];
  const COMMITTEE_A = 'committee-A';
  const COMMITTEE_B = 'committee-B';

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

  let service: CommitteeService;

  beforeEach(() => {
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
      {} as unknown as CommunityHallRepository,
      committeeRepo,
      membershipRepo,
    );
    service = new CommitteeService(committeeRepo, scope);
  });

  it('returns a committee the user belongs to', async () => {
    await expect(service.findById(COMMITTEE_A, USER)).resolves.toMatchObject({
      id: COMMITTEE_A,
    });
  });

  it('throws NotFoundException for a committee the user does not belong to', async () => {
    await expect(service.findById(COMMITTEE_B, USER)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lets an admin read any committee', async () => {
    await expect(service.findById(COMMITTEE_B, ADMIN)).resolves.toMatchObject({
      id: COMMITTEE_B,
    });
  });
});
