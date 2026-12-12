import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { FieldReportsService } from './field-reports.service';
import { SubmitFieldReportDto } from './dto/submit-field-report.dto';
import { VerifyFieldReportDto } from './dto/verify-field-report.dto';
import { ListFieldReportsDto } from './dto/list-field-reports.dto';

type AuthedRequest = { user: AuthenticatedUser };

@Controller('campaigns/:campaignId')
@UseGuards(JwtAuthGuard)
export class FieldReportsController {
  constructor(private readonly reports: FieldReportsService) {}

  @Post('assignments/:assignmentId/reports')
  submit(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Req() req: AuthedRequest,
    @Body() dto: SubmitFieldReportDto,
  ) {
    return this.reports.submit(
      campaignId,
      assignmentId,
      req.user.userId,
      dto,
    );
  }

  @Get('field-reports')
  list(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Req() req: AuthedRequest,
    @Query() filters: ListFieldReportsDto,
  ) {
    return this.reports.list(campaignId, req.user.userId, filters);
  }

  @Get('field-reports/my-reports')
  myReports(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.reports.myReports(campaignId, req.user.userId);
  }

  @Get('field-reports/:reportId')
  findOne(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.reports.findOne(campaignId, reportId, req.user.userId);
  }

  @Patch('field-reports/:reportId/verify')
  verify(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Req() req: AuthedRequest,
    @Body() dto: VerifyFieldReportDto,
  ) {
    return this.reports.verify(campaignId, reportId, req.user.userId, dto);
  }
}
