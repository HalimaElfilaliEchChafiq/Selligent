/**
 * @CurrentUser decorator.
 * Extracts the authenticated user object from the request context.
 * Use in controllers: `@CurrentUser() user: UserEntity`
 */
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: unknown }>();
    return request.user;
  },
);
