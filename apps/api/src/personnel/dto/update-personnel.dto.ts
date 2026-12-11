import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  Matches,
  ValidateIf,
} from 'class-validator';

export class UpdatePersonnelDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  @ValidateIf((_object, value) => value !== undefined && value !== null && value !== '')
  @Matches(/^\+?[0-9\s().-]{8,24}$/, {
    message: 'Phone must contain a valid international or local phone number.',
  })
  phone?: string | null;

  @IsOptional()
  @IsUUID('4')
  wardId?: string | null;
}