import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CaregiverAttendanceController } from './caregiver-attendance.controller';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../guards/roles.decorator';

describe('CaregiverAttendanceController — declared roles are enforced', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const prototype = CaregiverAttendanceController.prototype as unknown as Record<
    string,
    () => unknown
  >;
  const restricted = Object.getOwnPropertyNames(prototype).filter(
    (name) => name !== 'constructor' && reflector.get(Roles, prototype[name]),
  );

  const contextFor = (handler: string, roles: string[]): ExecutionContext =>
    ({
      getHandler: () => prototype[handler],
      getClass: () => CaregiverAttendanceController,
      switchToHttp: () => ({ getRequest: () => ({ user: { roles } }) }),
    }) as unknown as ExecutionContext;

  it('declares roles on the management endpoints', () => {
    expect(restricted.length).toBeGreaterThanOrEqual(15);
  });

  it('keeps the self-service mark free of role requirements', () => {
    expect(reflector.get(Roles, prototype['selfServiceMark'])).toBeUndefined();
    expect(
      guard.canActivate({
        getHandler: () => prototype['selfServiceMark'],
        getClass: () => CaregiverAttendanceController,
        switchToHttp: () => ({ getRequest: () => ({}) }),
      } as unknown as ExecutionContext),
    ).toBe(true);
  });

  it.each(restricted)('%s rejects a regular user with 403', (handler) => {
    expect(() => guard.canActivate(contextFor(handler, ['user']))).toThrow(
      ForbiddenException,
    );
  });

  it.each(restricted)('%s allows a technical companion', (handler) => {
    expect(guard.canActivate(contextFor(handler, ['user', 'AT']))).toBe(true);
  });

  it.each(restricted)('%s allows an admin', (handler) => {
    expect(guard.canActivate(contextFor(handler, ['admin']))).toBe(true);
  });

  it('activates the roles guard on the controller', () => {
    const guards: unknown[] =
      Reflect.getMetadata('__guards__', CaregiverAttendanceController) ?? [];
    expect(guards).toContain(RolesGuard);
  });
});
