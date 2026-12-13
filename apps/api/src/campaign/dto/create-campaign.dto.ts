
import {
  IsString,
  IsEnum,
  IsOptional,
  IsInt,
  MinLength,
  MaxLength,
  IsUUID,
  IsArray,
  ArrayUnique,
} from 'class-validator';

import { CampaignPosition } from '@prisma/client';
import { CampaignStatus } from '@prisma/client';



export class CreateCampaignDto {
  @IsUUID('4')
  organizationId!: string;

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
  @IsUUID('4')
  constituencyId?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  wardIds?: string[];

  // Inside CreateCampaignDto:
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  // Temporary compatibility for existing clients.
  @IsOptional()
  @IsUUID('4')
  wardId?: string;
}
