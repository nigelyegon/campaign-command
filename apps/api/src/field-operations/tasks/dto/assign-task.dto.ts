import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AssignmentTargetType } from '@prisma/client';

export class AssignTaskDto {
  @IsEnum(AssignmentTargetType)
  targetType!: AssignmentTargetType;

  @IsOptional()
  @IsString()
  personnelId?: string;

  @IsOptional()
  @IsString()
  teamId?: string;
}