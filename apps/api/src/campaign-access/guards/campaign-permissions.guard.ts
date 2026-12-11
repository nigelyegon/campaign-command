import {
    BadRequestException,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import {
    REQUIRED_CAMPAIGN_PERMISSIONS,
} from '../decorators/require-permissions.decorator';
import { CampaignPermissionsService } from '../campaign-permissions.service';
import { isUUID } from 'class-validator';

type AuthenticatedRequest = Request & {
    user?: AuthenticatedUser;
};

@Injectable()
export class CampaignPermissionsGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly permissionsService: CampaignPermissionsService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
            REQUIRED_CAMPAIGN_PERMISSIONS,
            [context.getHandler(), context.getClass()],
        );

        // Routes without permission metadata only need their other guards.
        if (!requiredPermissions?.length) {
            return true;
        }

        const request = context
            .switchToHttp()
            .getRequest<AuthenticatedRequest>();

        if (!request.user?.userId) {
            throw new UnauthorizedException('Authentication is required');
        }

        const rawCampaignId = request.params?.campaignId;

        const campaignId = Array.isArray(rawCampaignId)
            ? rawCampaignId[0]
            : rawCampaignId;

        if (
            typeof campaignId !== 'string' ||
            !isUUID(campaignId)
        ) {
            throw new BadRequestException(
                'A valid campaign ID is required for campaign permission checks',
            );
        }

        const permissions =
            await this.permissionsService.getEffectivePermissions(
                request.user.userId,
                campaignId,
            );

        const missing = requiredPermissions.filter(
            (permission) => !permissions.has(permission),
        );

        if (missing.length > 0) {
            throw new ForbiddenException(
                `You do not have the required campaign permissions: ${missing.join(', ')}`,
            );
        }

        return true;
    }
}