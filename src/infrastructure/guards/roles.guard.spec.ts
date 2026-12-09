import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';

@Roles(['admin'])
class ClassScoped {
  plain() {
    return undefined;
  }

  @Roles(['AT'])
  overridden() {
    return undefined;
  }
}

class HandlerScoped {
  @Roles(['admin'])
  guarded() {
    return undefined;
  }

  open() {
    return undefined;
  }
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  const contextFor = (
    target: new () => object,
    handlerName: string,
    user: { roles?: string[] } | undefined,
  ): ExecutionContext =>
    ({
      getHandler: () =>
        (target.prototype as Record<string, () => unknown>)[handlerName],
      getClass: () => target,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  it('enforces roles declared on the class', () => {
    expect(() =>
      guard.canActivate(contextFor(ClassScoped, 'plain', { roles: ['user'] })),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(contextFor(ClassScoped, 'plain', { roles: ['admin'] })),
    ).toBe(true);
  });

  it('lets roles declared on a handler take precedence over the class', () => {
    expect(
      guard.canActivate(contextFor(ClassScoped, 'overridden', { roles: ['AT'] })),
    ).toBe(true);
    expect(() =>
      guard.canActivate(
        contextFor(ClassScoped, 'overridden', { roles: ['user'] }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('enforces roles declared on a handler', () => {
    expect(() =>
      guard.canActivate(
        contextFor(HandlerScoped, 'guarded', { roles: ['user'] }),
      ),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(
        contextFor(HandlerScoped, 'guarded', { roles: ['admin'] }),
      ),
    ).toBe(true);
  });

  it('lets any authenticated user through when no roles are declared', () => {
    expect(
      guard.canActivate(contextFor(HandlerScoped, 'open', { roles: ['user'] })),
    ).toBe(true);
  });

  it('rejects a request without user roles', () => {
    expect(() =>
      guard.canActivate(contextFor(ClassScoped, 'plain', undefined)),
    ).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(contextFor(ClassScoped, 'plain', {})),
    ).toThrow(ForbiddenException);
  });
});
