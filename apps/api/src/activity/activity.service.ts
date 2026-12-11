
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { CampaignPermissionsService } from '../campaign-access/campaign-permissions.service';

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CampaignPermissionsService,
  ) {}

  private async assertCampaignPermission(
    userId: string,
    campaignId: string,
    permission: string,
  ): Promise<void> {
    await this.permissions.assertHasPermission(
      userId,
      campaignId,
      permission,
    );
  }

  /**
   * Create a campaign activity.
   */
  async create(
    userId: string,
    campaignId: string,
    dto: CreateActivityDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.create',
    );

    const pollingCentreId = dto.pollingCentreId?.trim() || null;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;

    if (
      startsAt &&
      Number.isNaN(startsAt.getTime())
    ) {
      throw new BadRequestException('Invalid activity start date');
    }

    if (
      endsAt &&
      Number.isNaN(endsAt.getTime())
    ) {
      throw new BadRequestException('Invalid activity end date');
    }

    if (
      startsAt &&
      endsAt &&
      endsAt.getTime() <= startsAt.getTime()
    ) {
      throw new BadRequestException(
        'Activity end time must be later than its start time',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const activity = await tx.activity.create({
        data: {
          campaignId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          pollingCentreId,
          startsAt,
          endsAt,
        },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: {
                select: { name: true },
              },
            },
          },
          assignments: {
            include: {
              personnel: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                },
              },
            },
          },
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_CREATED',
          entityType: 'Activity',
          entityId: activity.id,
          after: {
            title: activity.title,
            description: activity.description,
            status: activity.status,
            pollingCentreId: activity.pollingCentreId,
            startsAt: activity.startsAt?.toISOString() ?? null,
            endsAt: activity.endsAt?.toISOString() ?? null,
          },
        },
      });

      return activity;
    });
  }

  /**
   * Return active, non-deleted campaign activities.
   */
  async findAll(
    userId: string,
    campaignId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.view',
    );

    return this.prisma.activity.findMany({
      where: {
        campaignId,
        deletedAt: null,
      },
      include: {
        pollingCentre: {
          select: {
            id: true,
            name: true,
            ward: {
              select: { name: true },
            },
          },
        },
        assignments: {
          include: {
            personnel: {
              select: {
                id: true,
                fullName: true,
                phone: true,
              },
            },
            attendance: true,
          },
        },
      },
      orderBy: {
        startsAt: 'desc',
      },
    });
  }

  /**
   * Return soft-deleted campaign activities.
   * Access requires restore permission.
   */
  async findDeleted(
    userId: string,
    campaignId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.restore',
    );

    return this.prisma.activity.findMany({
      where: {
        campaignId,
        deletedAt: { not: null },
      },
      include: {
        pollingCentre: {
          select: {
            id: true,
            name: true,
            ward: {
              select: { name: true },
            },
          },
        },
        assignments: {
          include: {
            personnel: {
              select: {
                id: true,
                fullName: true,
                phone: true,
              },
            },
            attendance: true,
          },
        },
      },
      orderBy: {
        deletedAt: 'desc',
      },
    });
  }

  /**
   * Update the operational status of an activity.
   */
  async updateStatus(
    userId: string,
    campaignId: string,
    activityId: string,
    status: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.update',
    );

    const allowedStatuses = [
      'PLANNED',
      'ACTIVE',
      'COMPLETED',
      'CANCELLED',
    ];

    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException(
        `Status must be one of: ${allowedStatuses.join(', ')}`,
      );
    }

    const activity = await this.prisma.activity.findFirst({
      where: {
        id: activityId,
        campaignId,
        deletedAt: null,
      },
    });

    if (!activity) {
      throw new NotFoundException(
        'Active activity not found in this campaign',
      );
    }

    if (activity.status === status) {
      return activity;
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.activity.update({
        where: {
          id: activityId,
        },
        data: {
          status,
        },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: {
                select: { name: true },
              },
            },
          },
          assignments: {
            include: {
              personnel: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                },
              },
              attendance: true,
            },
          },
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_STATUS_UPDATED',
          entityType: 'Activity',
          entityId: activityId,
          before: {
            status: activity.status,
          },
          after: {
            status: updated.status,
          },
        },
      });

      return updated;
    });
  }

  /**
   * Assign active campaign personnel to an active activity.
   */
  async assignPersonnel(
    userId: string,
    campaignId: string,
    activityId: string,
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.assign',
    );

    const [activity, personnel] = await Promise.all([
      this.prisma.activity.findFirst({
        where: {
          id: activityId,
          campaignId,
          deletedAt: null,
        },
      }),
      this.prisma.personnel.findFirst({
        where: {
          id: personnelId,
          campaignId,
          status: 'ACTIVE',
          deletedAt: null,
        },
      }),
    ]);

    if (!activity) {
      throw new NotFoundException(
        'Active activity not found in this campaign',
      );
    }

    if (!personnel) {
      throw new NotFoundException(
        'Active personnel not found in this campaign',
      );
    }

    const existing =
      await this.prisma.activityAssignment.findUnique({
        where: {
          activityId_personnelId: {
            activityId,
            personnelId,
          },
        },
      });

    if (existing) {
      throw new ConflictException(
        'This personnel member is already assigned to the activity',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.activityAssignment.create({
        data: {
          activityId,
          personnelId,
        },
        include: {
          personnel: {
            select: {
              id: true,
              fullName: true,
              phone: true,
            },
          },
          attendance: true,
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_PERSONNEL_ASSIGNED',
          entityType: 'ActivityAssignment',
          entityId: assignment.id,
          after: {
            activityId,
            personnelId,
            personnelName: assignment.personnel.fullName,
          },
        },
      });

      return assignment;
    });
  }

  /**
   * Remove an assignment only when no attendance history exists.
   *
   * Note: permanent assignment-history preservation will require
   * an explicit unassignment lifecycle in the schema.
   */
  async unassignPersonnel(
    userId: string,
    campaignId: string,
    activityId: string,
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.assign',
    );

    const assignment =
      await this.prisma.activityAssignment.findFirst({
        where: {
          activityId,
          personnelId,
          activity: {
            campaignId,
            deletedAt: null,
          },
        },
      });

    if (!assignment) {
      throw new NotFoundException(
        'Activity assignment not found in this campaign',
      );
    }

    const attendance =
      await this.prisma.attendance.findUnique({
        where: {
          assignmentId: assignment.id,
        },
      });

    if (attendance) {
      throw new ConflictException(
        'This assignment has attendance history and cannot be removed',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_PERSONNEL_UNASSIGNED',
          entityType: 'ActivityAssignment',
          entityId: assignment.id,
          before: {
            activityId,
            personnelId,
          },
        },
      });

      await tx.activityAssignment.delete({
        where: {
          id: assignment.id,
        },
      });
    });

    return {
      message: 'Personnel unassigned successfully',
    };
  }

  /**
   * Soft-delete an activity.
   *
   * Related assignments and attendance records are retained.
   */
  async remove(
    userId: string,
    campaignId: string,
    activityId: string,
    reason?: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.delete',
    );

    const activity = await this.prisma.activity.findFirst({
      where: {
        id: activityId,
        campaignId,
        deletedAt: null,
      },
    });

    if (!activity) {
      throw new NotFoundException(
        'Active activity not found in this campaign',
      );
    }

    const deletionReason = reason?.trim() || null;

    return this.prisma.$transaction(async (tx) => {
      const deletedAt = new Date();

      const updated = await tx.activity.update({
        where: {
          id: activityId,
        },
        data: {
          deletedAt,
          deletedBy: userId,
          deletionReason,
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_SOFT_DELETED',
          entityType: 'Activity',
          entityId: activityId,
          before: {
            title: activity.title,
            status: activity.status,
            deletedAt: null,
          },
          after: {
            title: updated.title,
            status: updated.status,
            deletedAt: updated.deletedAt?.toISOString() ?? null,
            deletionReason: updated.deletionReason,
          },
        },
      });

      return {
        message: 'Activity moved to the recycle bin',
        activity: updated,
      };
    });
  }

  /**
   * Restore a previously soft-deleted activity.
   *
   * Original status, assignments and attendance are preserved.
   */
  async restore(
    userId: string,
    campaignId: string,
    activityId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.restore',
    );

    const activity = await this.prisma.activity.findFirst({
      where: {
        id: activityId,
        campaignId,
        deletedAt: { not: null },
      },
    });

    if (!activity) {
      throw new NotFoundException(
        'Deleted activity not found in this campaign',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const restored = await tx.activity.update({
        where: {
          id: activityId,
        },
        data: {
          deletedAt: null,
          deletedBy: null,
          deletionReason: null,
        },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: {
                select: { name: true },
              },
            },
          },
          assignments: {
            include: {
              personnel: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                },
              },
              attendance: true,
            },
          },
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'ACTIVITY_RESTORED',
          entityType: 'Activity',
          entityId: activityId,
          before: {
            title: activity.title,
            status: activity.status,
            deletedAt: activity.deletedAt?.toISOString() ?? null,
            deletionReason: activity.deletionReason,
          },
          after: {
            title: restored.title,
            status: restored.status,
            deletedAt: null,
          },
        },
      });

      return {
        message: 'Activity restored successfully',
        activity: restored,
      };
    });
  }
}
