import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto } from './dto/create-activity.dto';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertCampaignAccess(userId: string, campaignId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { campaignId_userId: { campaignId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('You do not have access to this campaign');
    }
  }

  async create(userId: string, campaignId: string, dto: CreateActivityDto) {
    await this.assertCampaignAccess(userId, campaignId);

    const pollingCentreId = dto.pollingCentreId?.trim() || null;

    return this.prisma.activity.create({
      data: {
        campaignId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        pollingCentreId,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
      include: {
        pollingCentre: { select: { id: true, name: true, ward: { select: { name: true } } } },
        assignments: {
          include: {
            personnel: { select: { id: true, fullName: true, phone: true } },
          },
        },
      },
    });
  }

  async findAll(userId: string, campaignId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    return this.prisma.activity.findMany({
      where: { campaignId },
      include: {
        pollingCentre: { select: { id: true, name: true, ward: { select: { name: true } } } },
        assignments: {
          include: {
            personnel: { select: { id: true, fullName: true, phone: true } },
          },
        },
      },
      orderBy: { startsAt: 'desc' },
    });
  }

  async updateStatus(userId: string, campaignId: string, activityId: string, status: string) {
    await this.assertCampaignAccess(userId, campaignId);

    const activity = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!activity || activity.campaignId !== campaignId) {
      throw new NotFoundException('Activity not found');
    }

    const allowed = ['PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED'];
    if (!allowed.includes(status)) {
      throw new NotFoundException(`Status must be one of: ${allowed.join(', ')}`);
    }

    return this.prisma.activity.update({
      where: { id: activityId },
      data: { status },
      include: {
        pollingCentre: { select: { id: true, name: true, ward: { select: { name: true } } } },
        assignments: {
          include: {
            personnel: { select: { id: true, fullName: true, phone: true } },
          },
        },
      },
    });
  }

  async assignPersonnel(userId: string, campaignId: string, activityId: string, personnelId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    // Verify activity and personnel both belong to this campaign
    const [activity, personnel] = await Promise.all([
      this.prisma.activity.findUnique({ where: { id: activityId } }),
      this.prisma.personnel.findUnique({ where: { id: personnelId } }),
    ]);

    if (!activity || activity.campaignId !== campaignId) {
      throw new NotFoundException('Activity not found in this campaign');
    }
    if (!personnel || personnel.campaignId !== campaignId) {
      throw new NotFoundException('Personnel not found in this campaign');
    }

    return this.prisma.activityAssignment.create({
      data: { activityId, personnelId },
      include: {
        personnel: { select: { id: true, fullName: true, phone: true } },
      },
    });
  }

  async unassignPersonnel(userId: string, campaignId: string, activityId: string, personnelId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    await this.prisma.activityAssignment.deleteMany({
      where: { activityId, personnelId },
    });

    return { message: 'Personnel unassigned' };
  }

  async remove(userId: string, campaignId: string, activityId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    const activity = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!activity || activity.campaignId !== campaignId) {
      throw new NotFoundException('Activity not found');
    }

    await this.prisma.activity.delete({ where: { id: activityId } });
    return { message: 'Activity removed' };
  }
}