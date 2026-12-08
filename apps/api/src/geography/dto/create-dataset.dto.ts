
import {
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Prisma } from '@prisma/client';

export class CreateDatasetDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  publisher!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  sourceName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  version!: string;

  @IsOptional()
  @IsString()
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
  })
  @MaxLength(2048)
  sourceUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  licence?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  publishedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  checksum?: string;

  @IsOptional()
  @IsObject()
  metadata?: Prisma.InputJsonObject;
}
