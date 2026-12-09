import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

/**
 * Obtiene los roles del usuario autenticado, o una lista vacía si no hay usuario.
 */
export const CurrentUserRoles = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string[] => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.roles ?? [];
  },
);
