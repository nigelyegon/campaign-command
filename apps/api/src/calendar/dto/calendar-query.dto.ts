import { Type } from "class-transformer";
import { IsOptional, IsUUID, IsISO8601 } from "class-validator";

export class CalendarQueryDto {
  @IsISO8601()
  from!: string;

  @IsISO8601()
  to!: string;

  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @IsOptional()
  @IsUUID()
  personnelId?: string;

  @IsOptional()
  @IsUUID()
  teamId?: string;
}