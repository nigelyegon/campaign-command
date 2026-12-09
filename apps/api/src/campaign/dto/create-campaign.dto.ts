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

  // Preferred field: one campaign can target multiple wards.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  wardIds?: string[];

  // Temporary compatibility for clients still submitting one ward.
  @IsOptional()
  @IsUUID('4')
  wardId?: string;
}
