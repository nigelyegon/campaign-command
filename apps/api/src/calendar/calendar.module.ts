import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { CampaignAccessModule } from "../campaign-access/campaign-access.module";
import { CalendarController } from "./calendar.controller";
import { CalendarService } from "./calendar.service";

@Module({
  imports: [PrismaModule, CampaignAccessModule],
  controllers: [CalendarController],
  providers: [CalendarService],
})
export class CalendarModule {}