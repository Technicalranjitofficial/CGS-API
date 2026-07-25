/**
 * RolesGuard
 * Must be applied AFTER UserGuard (which populates request.user).
 * Checks that the JWT's role is in the list set by @Roles().
 *
 * Usage:
 *   @Roles('SUPER_ADMIN', 'ADMIN')
 *   @UseGuards(UserGuard, RolesGuard)
 *   deleteUser() { ... }
 *
 * If @Roles() is not applied to a route, this guard allows all authenticated users.
 */
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorator/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No @Roles() decorator — allow any authenticated user
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const user = request['user'] as { role?: string } | undefined;

    if (!user?.role || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException(
        `Access denied. Required role(s): ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }
}
