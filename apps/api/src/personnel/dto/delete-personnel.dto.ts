import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class DeletePersonnelDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}