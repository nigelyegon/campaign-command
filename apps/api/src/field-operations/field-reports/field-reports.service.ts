import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentTargetType,
  FieldReportStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignPermissionsService } from '../../campaign-access/campaign-permissions.service';
import { SubmitFieldReportDto } from './dto/submit-field-report.dto';
import { VerifyFieldReportDto } from './dto/verify-field-report.dto';
import { ListFieldReportsDto } from './dto/list-field-reports.dto';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class FieldReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CampaignPermissionsService,
    private readonly notifications: NotificationsService,
  ) {}

  async submit(
    campaignId: string,
    assignmentId: string,
    userId: string,
    dto: SubmitFieldReportDto,
  ) {
    await this.access.assertHasPermission(
      userId,
      campaignId,
      'field_reports.submit',
    );

    const assignment = await this.prisma.taskAssignment.findFirst({
      where: {
        id: assignmentId,
        task: { campaignId, deletedAt: null },
      },
      include: {
        personnel: { select: { id: true } },
        team: {
          include: {
            memberships: {
              where: { leftAt: null },
              select: { personnelId: true },
            },
          },
        },
      },
    });
    if (!assignment) {
      throw new NotFoundException('Assignment not found.');
    }

    const personnel = await this.prisma.personnel.findFirst({
      where: { campaignId, userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!personnel) {
      throw new ForbiddenException(
        'You have no active personnel record in this campaign.',
      );
    }

    const ownsDirectly =
      assignment.targetType === AssignmentTargetType.PERSONNEL &&
      assignment.personnelId === personnel.id;

    const ownsViaTeam =
      assignment.targetType === AssignmentTargetType.TEAM &&
      (assignment.team?.memberships.some(
        (m) => m.personnelId === personnel.id,
      ) ?? false);

    if (!ownsDirectly && !ownsViaTeam) {
      throw new ForbiddenException(
        'You are not assigned to this task.',
      );
    }

    const pending = await this.prisma.fieldReport.findFirst({
      where: {
        assignmentId,
        submittedById: userId,
        status: FieldReportStatus.SUBMITTED,
      },
      select: { id: true },
    });
    if (pending) {
      throw new BadRequestException(
        'You already have a pending report on this assignment. Wait for verification before submitting another.',
      );
    }

    return this.prisma.fieldReport.create({
      data: {
        campaignId,
        assignmentId,
        submittedById: userId,
        summary: dto.summary.trim(),
        evidenceUrls: dto.evidenceUrls ?? [],
        status: FieldReportStatus.SUBMITTED,
      },
      include: {
        assignment: {
          include: {
            task: { select: { id: true, title: true, status: true } },
          },
        },
      },
    });
  }

  async list(
    campaignId: string,
    userId: string,
    filters: ListFieldReportsDto,
  ) {
    await this.access.assertHasPermission(
      userId,
      campaignId,
      'field_reports.view',
    );

    const where: Prisma.FieldReportWhereInput = {
      campaignId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.assignmentId
        ? { assignmentId: filters.assignmentId }
        : {}),
      ...(filters.submittedById
        ? { submittedById: filters.submittedById }
        : {}),
    };

    return this.prisma.fieldReport.findMany({
      where,
      include: {
        assignment: {
          include: {
            task: { select: { id: true, title: true } },
            personnel: { select: { id: true, fullName: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(campaignId: string, reportId: string, userId: string) {
    await this.access.assertHasPermission(
      userId,
      campaignId,
      'field_reports.view',
    );

    const report = await this.prisma.fieldReport.findFirst({
      where: { id: reportId, campaignId },
      include: {
        assignment: {
          include: {
            task: true,
            personnel: { select: { id: true, fullName: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Report not found.');
    return report;
  }

  async verify(
    campaignId: string,
    reportId: string,
    userId: string,
    dto: VerifyFieldReportDto,
  ) {
    await this.access.assertHasPermission(
      userId,
      campaignId,
      'field_reports.verify',
    );

    const report = await this.prisma.fieldReport.findFirst({
      where: { id: reportId, campaignId },
      include: {
        assignment: { select: { id: true, taskId: true } },
      },
    });
    if (!report) throw new NotFoundException('Report not found.');

    if (report.status !== FieldReportStatus.SUBMITTED) {
      throw new BadRequestException(
        `Report is already ${report.status.toLowerCase()}.`,
      );
    }

    const updated = await this.prisma.fieldReport.update({
      where: { id: reportId },
      data: {
        status: dto.status as FieldReportStatus,
        verifiedById: userId,
        verifiedAt: new Date(),
      },
      include: {
        assignment: { select: { id: true, taskId: true } },
      },
    });

    if (dto.status === 'VERIFIED') {
      await this.prisma.taskAssignment.updateMany({
        where: {
          id: report.assignment.id,
          status: { notIn: ['VERIFIED', 'CANCELLED'] },
        },
        data: {
          status: 'VERIFIED',
          completedAt: new Date(),
        },
      });
    }

    return updated;
  }

  async myReports(campaignId: string, userId: string) {
    await this.access.assertHasPermission(
      userId,
      campaignId,
      'field_reports.submit',
    );

    return this.prisma.fieldReport.findMany({
      where: { campaignId, submittedById: userId },
      include: {
        assignment: {
          include: {
            task: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
