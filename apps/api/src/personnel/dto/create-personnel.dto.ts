import { IsString, IsOptional, MinLength, MaxLength, IsUUID } from 'class-validator';

export class CreatePersonnelDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsUUID()
  wardId?: string;
}