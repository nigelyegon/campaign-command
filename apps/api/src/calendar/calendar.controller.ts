import { Controller, Get, Query, Request, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CalendarService } from "./calendar.service";
import { CalendarQueryDto } from "./dto/calendar-query.dto";

@Controller("calendar")
@UseGuards(JwtAuthGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get("events")
  getEvents(
    @Query() query: CalendarQueryDto,
    @Request() req: { user: { userId: string } },
  ) {
    return this.calendar.getEvents(query, req.user.userId);
  }
}