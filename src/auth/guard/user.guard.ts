/**
 * UserGuard
 * Validates a Bearer JWT issued to any authenticated user (any role).
 * Attaches the decoded payload to request.user.
 *
 * JWT payload shape:
 *   { sub: string, email: string, name: string, role: UserRole }
 *
 * Use this guard on any route that requires authentication regardless of role.
 * For role-specific access, layer RolesGuard on top (see roles.guard.ts).
 */
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserGuard implements CanActivate {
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

    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      // Unified: attach as request.user for all roles
      request['user'] = payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    return true;
  }
}
