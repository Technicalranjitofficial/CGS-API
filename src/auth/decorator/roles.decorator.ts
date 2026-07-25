/**
 * @Roles() decorator
 * Attach to a route or controller to specify which roles are allowed.
 * Must be used together with RolesGuard.
 *
 * Usage:
 *   @Roles('SUPER_ADMIN', 'ADMIN')
 *   @UseGuards(UserGuard, RolesGuard)
 *   @Get('sensitive-route')
 *   sensitiveRoute() { ... }
 */
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
