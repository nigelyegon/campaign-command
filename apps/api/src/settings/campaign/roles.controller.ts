import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { CampaignPermissionsGuard } from '../../campaign-access/guards/campaign-permissions.guard';
import { RequirePermissions } from '../../campaign-access/decorators/require-permissions.decorator';
import { SetCampaignRolesDto } from '../dto/set-campaign-roles.dto';
import { CampaignRolesService } from './roles.service';

type AuthenticatedRequest = Request & { user: AuthenticatedUser };

@Controller('settings/campaigns/:campaignId')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class CampaignRolesController {
  constructor(private readonly roles: CampaignRolesService) {}

  @Get('roles')
  @RequirePermissions('access.roles.view')
  listRoles(@Param('campaignId', ParseUUIDPipe) campaignId: string) {
    return this.roles.listRoles(campaignId);
  }

  @Get('users')
  @RequirePermissions('access.memberships.view')
  listMembers(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query('search') search?: string,
    @Query('roleKey') roleKey?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.roles.listMembers(campaignId, {
      search,
      roleKey,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Put('users/:userId/roles')
  @RequirePermissions('access.roles.assign')
  setUserRoles(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetCampaignRolesDto,
  ) {
    return this.roles.setUserRoles(campaignId, userId, dto, req.user.userId);
  }
}