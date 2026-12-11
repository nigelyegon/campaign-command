import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CampaignPermissionsService } from './campaign-permissions.service';
import { CampaignPermissionsGuard } from './guards/campaign-permissions.guard';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('campaigns/:campaignId/permissions')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class CampaignAccessController {
  constructor(
    private readonly permissions: CampaignPermissionsService,
  ) {}

  @Get()
  async findMine(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
  ) {
    const permissions =
      await this.permissions.getEffectivePermissions(
        req.user.userId,
        campaignId,
      );

    return {
      campaignId,
      permissions: [...permissions],
    };
  }
}