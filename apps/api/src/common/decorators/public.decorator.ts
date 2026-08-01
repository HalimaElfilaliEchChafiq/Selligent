/**
 * @Public decorator.
 * Marks a route as publicly accessible (bypasses JwtAuthGuard).
 * Use: `@Public()` on any controller method or controller class.
 */
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
