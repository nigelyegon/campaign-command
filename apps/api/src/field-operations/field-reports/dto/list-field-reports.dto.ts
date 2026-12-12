import { IsEnum, IsOptional, IsString } from 'class-validator';
import { FieldReportStatus } from '@prisma/client';

export class ListFieldReportsDto {
  @IsOptional()
  @IsEnum(FieldReportStatus)
  status?: FieldReportStatus;

  @IsOptional()
  @IsString()
  assignmentId?: string;

  @IsOptional()
  @IsString()
  submittedById?: string;
}
