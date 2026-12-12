import { IsIn } from 'class-validator';

export class VerifyFieldReportDto {
  @IsIn(['VERIFIED', 'REJECTED'])
  status!: 'VERIFIED' | 'REJECTED';
}
