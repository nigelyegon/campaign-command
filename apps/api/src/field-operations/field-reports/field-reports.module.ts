import { Module } from '@nestjs/common';
import { FieldReportsController } from './field-reports.controller';
import { FieldReportsService } from './field-reports.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { CampaignAccessModule } from '../../campaign-access/campaign-access.module';

@Module({
  imports: [PrismaModule, CampaignAccessModule],
  controllers: [FieldReportsController],
  providers: [FieldReportsService],
  exports: [FieldReportsService],
})
export class FieldReportsModule {}
