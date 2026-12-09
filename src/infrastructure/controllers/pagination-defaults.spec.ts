import { ChildController } from './child.controller';
import { CommitteeController } from './committee.controller';
import { CommitteeMembershipController } from './committee-membership.controller';
import { CommunityHallController } from './community-hall.controller';
import { DEFAULT_PAGE_LIMIT } from 'src/common/constants/pagination.constants';

describe('List endpoints without an explicit limit', () => {
  const asService = <T>(methods: Record<string, jest.Mock>) =>
    methods as unknown as T;

  it('exposes a default page size large enough to return full catalogs', () => {
    expect(DEFAULT_PAGE_LIMIT).toBeGreaterThanOrEqual(1000);
  });

  it('lists all community halls', async () => {
    const service = { findAll: jest.fn().mockResolvedValue([]) };
    const controller = new CommunityHallController(asService(service));

    await controller.findAll();

    expect(service.findAll).toHaveBeenCalledWith(DEFAULT_PAGE_LIMIT, 0);
  });

  it('lists all halls of a committee', async () => {
    const service = { findAllByCommitteeRef: jest.fn().mockResolvedValue([]) };
    const controller = new CommunityHallController(asService(service));

    await controller.findAllByCommittee('committee-id', ['admin']);

    expect(service.findAllByCommitteeRef).toHaveBeenCalledWith(
      'committee-id',
      ['admin'],
      DEFAULT_PAGE_LIMIT,
      0,
    );
  });

  it('lists all committees', async () => {
    const service = { findAll: jest.fn().mockResolvedValue([]) };
    const controller = new CommitteeController(asService(service));

    await controller.findAll();

    expect(service.findAll).toHaveBeenCalledWith(DEFAULT_PAGE_LIMIT, 0);
  });

  it('lists all committee memberships', async () => {
    const service = { findAll: jest.fn().mockResolvedValue([]) };
    const controller = new CommitteeMembershipController(asService(service));

    await controller.findAll();

    expect(service.findAll).toHaveBeenCalledWith(DEFAULT_PAGE_LIMIT, 0);
  });

  it('lists all memberships of the current user', async () => {
    const service = {
      findCommitteesOfCurrentUser: jest.fn().mockResolvedValue([]),
    };
    const controller = new CommitteeMembershipController(asService(service));

    await controller.findMine();

    expect(service.findCommitteesOfCurrentUser).toHaveBeenCalledWith(
      DEFAULT_PAGE_LIMIT,
      0,
    );
  });

  it('lists all children of the current user', async () => {
    const service = { findAllByCurrentUser: jest.fn().mockResolvedValue([]) };
    const controller = new ChildController(
      asService(service),
      asService({}),
      asService({}),
      asService({}),
    );

    await controller.findAll(['user']);
    await controller.findAllByUser(['user']);

    expect(service.findAllByCurrentUser).toHaveBeenNthCalledWith(
      1,
      ['user'],
      DEFAULT_PAGE_LIMIT,
      0,
    );
    expect(service.findAllByCurrentUser).toHaveBeenNthCalledWith(
      2,
      ['user'],
      DEFAULT_PAGE_LIMIT,
      0,
    );
  });

  it('still honours an explicit limit and offset', async () => {
    const service = { findAll: jest.fn().mockResolvedValue([]) };
    const controller = new CommitteeController(asService(service));

    await controller.findAll('5', '10');

    expect(service.findAll).toHaveBeenCalledWith(5, 10);
  });
});
