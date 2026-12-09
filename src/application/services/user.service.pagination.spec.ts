import { UserService } from './user.service';
import type { UserRepository } from 'src/domain/repositories/user.repository';
import { DEFAULT_PAGE_LIMIT } from 'src/common/constants/pagination.constants';

describe('UserService.findAll', () => {
  it('requests the full user list instead of the repository default page', async () => {
    const userRepo = {
      findAll: jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<UserRepository>;
    const service = new UserService(userRepo);

    await service.findAll();

    expect(userRepo.findAll).toHaveBeenCalledWith(DEFAULT_PAGE_LIMIT, 0);
  });
});
