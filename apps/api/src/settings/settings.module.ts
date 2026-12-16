import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';
import { CampaignAccessModule } from '../campaign-access/campaign-access.module';
import { PlatformUsersController } from './platform/users.controller';
import { PlatformUsersService } from './platform/users.service';
import { CampaignRolesController } from './campaign/roles.controller';
import { CampaignRolesService } from './campaign/roles.service';

@Module({
  imports: [PrismaModule, CampaignAccessModule],
  controllers: [PlatformUsersController, CampaignRolesController],
  providers: [PlatformUsersService, CampaignRolesService],
})
export class SettingsModule {}