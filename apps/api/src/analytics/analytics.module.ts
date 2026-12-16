import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';
import { CampaignAccessModule } from '../campaign-access/campaign-access.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [PrismaModule, CampaignAccessModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}