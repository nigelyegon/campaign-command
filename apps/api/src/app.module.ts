import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { HealthController } from "./health.controller";
import { CampaignModule } from "./campaign/campaign.module";
import { GeographyModule } from "./geography/geography.module";
import { PersonnelModule } from "./personnel/personnel.module";
import { ActivityModule } from './activity/activity.module';
import { CampaignAccessModule } from './campaign-access/campaign-access.module';
import { OrganizationModule } from './organization/organization.module';
import { TeamsModule } from './teams/teams.module';
import { FieldOperationsModule } from './field-operations/field-operations.module';
import { CalendarModule } from "./calendar/calendar.module";
import { ProfileModule } from './profile/profile.module';
import { SettingsModule } from './settings/settings.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnalyticsModule } from './analytics/analytics.module';

@Module({
  imports: [
    PrismaModule,
    CampaignAccessModule,
    AnalyticsModule,
    CalendarModule,
    AuthModule,
    OrganizationModule,
    CampaignModule,
    GeographyModule,
    PersonnelModule,
    TeamsModule,
    FieldOperationsModule,
    ActivityModule,
    ProfileModule,
    SettingsModule,
    NotificationsModule,
    ThrottlerModule.forRoot([
      { name: "default", ttl: 60_000, limit: 100 }
    ])
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }]
})
export class AppModule {}