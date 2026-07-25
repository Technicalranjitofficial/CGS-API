/**
 * AdminGuard
 * Extends UserGuard — verifies a valid JWT AND checks that the user's role
 * is ADMIN or SUPER_ADMIN.
 *
 * Migration note: Previously this guard queried the separate Admin model.
 * Now all admin users are rows in the User collection with role=ADMIN/SUPER_ADMIN.
 * The JWT payload carries the role, so no DB round-trip is needed here.
 *
 * For more granular role checks (e.g. SUPER_ADMIN only) use RolesGuard.
 */
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization as string | undefined;

    if (!authHeader)
      throw new UnauthorizedException('Missing authorization header');

    const [scheme, token] = authHeader.split(' ');
    if (scheme !== 'Bearer' || !token)
      throw new UnauthorizedException('Invalid token format — expected: Bearer <token>');

    let payload: Record<string, any>;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (!ADMIN_ROLES.has(payload['role'])) {
      throw new ForbiddenException('Insufficient permissions — ADMIN role required');
    }

    // Attach as request.user for consistency with UserGuard
    request['user'] = payload;
    // Also keep request.admin for backwards compatibility during migration
    request['admin'] = payload;

    return true;
  }
}
