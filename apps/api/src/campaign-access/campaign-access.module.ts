import { Global, Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';
import { CampaignAccessController } from './campaign-access.controller';
import { CampaignPermissionsService } from './campaign-permissions.service';
import { CampaignPermissionsGuard } from './guards/campaign-permissions.guard';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [CampaignAccessController],
  providers: [
    CampaignPermissionsService,
    CampaignPermissionsGuard,
  ],
  exports: [
    CampaignPermissionsService,
    CampaignPermissionsGuard,
  ],
})
export class CampaignAccessModule {}