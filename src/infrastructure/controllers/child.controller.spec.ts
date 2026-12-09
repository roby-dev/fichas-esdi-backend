import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChildController } from './child.controller';
import { RolesGuard } from '../guards/roles.guard';

describe('ChildController — grouped-by-user access', () => {
  const handler = ChildController.prototype.findGroupedByUser;
  const guard = new RolesGuard(new Reflector());

  const contextFor = (roles: string[]): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => ChildController,
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles } }),
      }),
    }) as unknown as ExecutionContext;

  it('attaches the roles guard to the endpoint', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', handler) ?? [];
    expect(guards).toContain(RolesGuard);
  });

  it('rejects a non-admin user', () => {
    expect(() => guard.canActivate(contextFor(['user']))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a technical companion that is not admin', () => {
    expect(() => guard.canActivate(contextFor(['user', 'AT']))).toThrow(
      ForbiddenException,
    );
  });

  it('allows an admin', () => {
    expect(guard.canActivate(contextFor(['admin']))).toBe(true);
  });
});
