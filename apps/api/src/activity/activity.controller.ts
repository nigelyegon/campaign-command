import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { ActivityService } from './activity.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CampaignPermissionsGuard } from '../campaign-access/guards/campaign-permissions.guard';
import { RequirePermissions } from '../campaign-access/decorators/require-permissions.decorator';

@Controller('campaigns/:campaignId/activities')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class ActivityController {
  constructor(
    private readonly activityService: ActivityService,
  ) { }

  @Post()
  @RequirePermissions('activities.create')
  create(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Body() dto: CreateActivityDto,
  ) {
    return this.activityService.create(
      req.user.userId,
      campaignId,
      dto,
    );
  }

  @Get()
  @RequirePermissions('activities.view')
  findAll(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
  ) {
    return this.activityService.findAll(
      req.user.userId,
      campaignId,
    );
  }

  // ─── Full activity edit (title, description, dates, ward, location) ───
  @Patch(':activityId')
  @RequirePermissions('activities.update')
  update(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.activityService.update(
      req.user.userId,
      campaignId,
      activityId,
      dto,
    );
  }

  @Patch(':activityId/status')
  @RequirePermissions('activities.update')
  updateStatus(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
    @Body('status') status: string,
  ) {
    return this.activityService.updateStatus(
      req.user.userId,
      campaignId,
      activityId,
      status,
    );
  }

  @Post(':activityId/assign/:personnelId')
  @RequirePermissions('activities.assign')
  assign(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
    @Param('personnelId') personnelId: string,
  ) {
    return this.activityService.assignPersonnel(
      req.user.userId,
      campaignId,
      activityId,
      personnelId,
    );
  }

  @Delete(':activityId/assign/:personnelId')
  @RequirePermissions('activities.assign')
  unassign(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
    @Param('personnelId') personnelId: string,
  ) {
    return this.activityService.unassignPersonnel(
      req.user.userId,
      campaignId,
      activityId,
      personnelId,
    );
  }

  @Get('deleted')
  @RequirePermissions('activities.restore')
  findDeleted(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
  ) {
    return this.activityService.findDeleted(
      req.user.userId,
      campaignId,
    );
  }

  @Patch(':activityId/restore')
  @RequirePermissions('activities.restore')
  restore(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
  ) {
    return this.activityService.restore(
      req.user.userId,
      campaignId,
      activityId,
    );
  }

  @Delete(':activityId')
  @RequirePermissions('activities.delete')
  remove(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('activityId') activityId: string,
  ) {
    return this.activityService.remove(
      req.user.userId,
      campaignId,
      activityId,
    );
  }
}
