import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CampaignAccessModule } from '../../campaign-access/campaign-access.module';
import { FieldOperationsMapController } from './field-operations-map.controller';
import { FieldOperationsMapService } from './field-operations-map.service';

@Module({
  imports: [PrismaModule, CampaignAccessModule],
  controllers: [FieldOperationsMapController],
  providers: [FieldOperationsMapService],
})
export class FieldOperationsMapModule {}