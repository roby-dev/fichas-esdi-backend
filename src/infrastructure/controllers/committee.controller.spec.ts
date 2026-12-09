import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CommitteeController } from './committee.controller';
import { RolesGuard } from '../guards/roles.guard';

describe('CommitteeController — admin-only write endpoints', () => {
  const guard = new RolesGuard(new Reflector());

  const contextFor = (
    handler: (...args: never[]) => unknown,
    roles: string[],
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => CommitteeController,
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles } }),
      }),
    }) as unknown as ExecutionContext;

  const writeHandlers: [string, (...args: never[]) => unknown][] = [
    ['create', CommitteeController.prototype.create],
    ['update', CommitteeController.prototype.update],
  ];

  it.each(writeHandlers)('attaches the roles guard to %s', (_name, handler) => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', handler) ?? [];
    expect(guards).toContain(RolesGuard);
  });

  it.each(writeHandlers)('rejects a non-admin on %s', (_name, handler) => {
    expect(() => guard.canActivate(contextFor(handler, ['user']))).toThrow(
      ForbiddenException,
    );
  });

  it.each(writeHandlers)('allows an admin on %s', (_name, handler) => {
    expect(guard.canActivate(contextFor(handler, ['admin']))).toBe(true);
  });
});
