import { IsString, IsEnum, IsOptional, IsInt, MinLength, MaxLength, IsUUID } from 'class-validator';
import { CampaignPosition } from '@prisma/client';

export class CreateCampaignDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsEnum(CampaignPosition)
  positionType!: CampaignPosition;

  @IsOptional()
  @IsInt()
  electionYear?: number;

  @IsOptional()
  @IsUUID()
  constituencyId?: string;

  @IsOptional()
  @IsUUID()
  wardId?: string;
}