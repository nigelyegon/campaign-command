import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CampaignPermissionsGuard } from '../campaign-access/guards/campaign-permissions.guard';
import { RequirePermissions } from '../campaign-access/decorators/require-permissions.decorator';
import {
  AnalyticsRangeDto,
  PersonnelWorkloadDto,
  TrendQueryDto,
} from './dto/analytics-range.dto';
import { AnalyticsService } from './analytics.service';

@Controller('analytics/campaigns/:campaignId')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @RequirePermissions('performance.view')
  overview(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: AnalyticsRangeDto,
  ) {
    return this.analytics.overview(campaignId, q.from, q.to);
  }

  @Get('tasks-by-status')
  @RequirePermissions('tasks.view')
  tasksByStatus(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: AnalyticsRangeDto,
  ) {
    return this.analytics.tasksByStatus(campaignId, q.from, q.to);
  }

  @Get('activities-by-ward')
  @RequirePermissions('activities.view')
  activitiesByWard(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: AnalyticsRangeDto,
  ) {
    return this.analytics.activitiesByWard(campaignId, q.from, q.to);
  }

  @Get('personnel-workload')
  @RequirePermissions('performance.view')
  personnelWorkload(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: PersonnelWorkloadDto,
  ) {
    return this.analytics.personnelWorkload(
      campaignId,
      q.from,
      q.to,
      q.limit,
    );
  }

  @Get('reports-by-status')
  @RequirePermissions('field_reports.view')
  reportsByStatus(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: AnalyticsRangeDto,
  ) {
    return this.analytics.reportsByStatus(campaignId, q.from, q.to);
  }

  @Get('trends')
  @RequirePermissions('reporting.view')
  trends(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() q: TrendQueryDto,
  ) {
    return this.analytics.trends(campaignId, q.from, q.to, q.granularity);
  }
}
