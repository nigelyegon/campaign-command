import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class DeleteTeamDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
