import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PlatformRole } from '@prisma/client';
import { Request } from 'express';

import { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';

type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

/**
 * Requires the authenticated user to have platformRole === SUPER_ADMIN.
 * Runs after JwtAuthGuard, which populates request.user.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.user?.userId) {
      throw new UnauthorizedException('Authentication is required');
    }

    if (request.user.platformRole !== PlatformRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only platform super admins can perform this action',
      );
    }

    return true;
  }
}