import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminDashboardController } from './admin-dashboard.controller';
import { AdminUsersController } from './admin-users.controller';
import { AuditController } from './audit.controller';
import { ChildController } from './child.controller';
import { CommitteeController } from './committee.controller';
import { CommunityHallController } from './community-hall.controller';
import { SessionController } from './session.controller';
import { UserController } from './user.controller';
import { RolesGuard } from '../guards/roles.guard';

type Controller = { prototype: object; name: string };

const adminOnly: [Controller, string[]][] = [
  [AdminUsersController, ['resetPassword']],
  [AdminDashboardController, ['getStats']],
  [AuditController, ['findAll']],
  [SessionController, ['getSummary', 'findAll']],
  [UserController, ['createUser', 'assignRoles', 'findAll', 'findById']],
  [CommitteeController, ['create', 'update', 'findAll']],
  [CommunityHallController, ['create', 'findAll']],
  [ChildController, ['findGroupedByUser']],
];

const cases = adminOnly.flatMap(([controller, handlers]) =>
  handlers.map((handler) => [controller, handler] as const),
);

describe('Admin-only endpoints with the real RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  const contextFor = (
    controller: Controller,
    handler: string,
    roles: string[],
  ): ExecutionContext =>
    ({
      getHandler: () =>
        (controller.prototype as Record<string, () => unknown>)[handler],
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ user: { roles } }) }),
    }) as unknown as ExecutionContext;

  it.each(cases)('%s.%s activates the roles guard', (controller, handler) => {
    const proto = controller.prototype as Record<string, () => unknown>;
    const onHandler: unknown[] =
      Reflect.getMetadata('__guards__', proto[handler]) ?? [];
    const onClass: unknown[] = Reflect.getMetadata('__guards__', controller) ?? [];

    expect([...onHandler, ...onClass]).toContain(RolesGuard);
  });

  it.each(cases)('%s.%s rejects a regular user', (controller, handler) => {
    expect(() =>
      guard.canActivate(contextFor(controller, handler, ['user'])),
    ).toThrow(ForbiddenException);
  });

  it.each(cases)(
    '%s.%s rejects a technical companion',
    (controller, handler) => {
      expect(() =>
        guard.canActivate(contextFor(controller, handler, ['user', 'AT'])),
      ).toThrow(ForbiddenException);
    },
  );

  it.each(cases)('%s.%s allows an admin', (controller, handler) => {
    expect(guard.canActivate(contextFor(controller, handler, ['admin']))).toBe(
      true,
    );
  });
});
