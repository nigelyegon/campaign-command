import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GeoPointDto {
  @IsIn(['Point'])
  type!: 'Point';

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({}, { each: true })
  coordinates!: [number, number];
}

export class GeoMultiPolygonDto {
  @IsIn(['MultiPolygon'])
  type!: 'MultiPolygon';

  @IsArray()
  coordinates!: number[][][][];
}

export class LocationDto {
  @IsOptional()
  @IsUUID()
  wardId?: string;

  @IsOptional()
  @IsUUID()
  constituencyId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GeoPointDto)
  point?: GeoPointDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GeoMultiPolygonDto)
  area?: GeoMultiPolygonDto;
}