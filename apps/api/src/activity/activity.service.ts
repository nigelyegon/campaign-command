import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { LocationDto } from '../field-operations/tasks/dto/location.dto';
import { CampaignPermissionsService } from '../campaign-access/campaign-permissions.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CampaignPermissionsService,
    private readonly notifications: NotificationsService,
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
   * Fetch spatial columns for one or more activities.
   */
  private async fetchSpatialMap(
    activityIds: string[],
  ): Promise<Map<string, { point: unknown; area: unknown }>> {
    if (activityIds.length === 0) return new Map();

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; point: unknown; area: unknown }>
    >`
      SELECT
        id,
        CASE WHEN "locationPoint" IS NOT NULL
          THEN ST_AsGeoJSON(ST_Transform("locationPoint"::geometry, 4326))::json
          ELSE NULL
        END AS point,
        CASE WHEN "locationArea" IS NOT NULL
          THEN ST_AsGeoJSON(ST_Transform("locationArea"::geometry, 4326))::json
          ELSE NULL
        END AS area
      FROM "Activity"
      WHERE id = ANY(${activityIds}::uuid[])
    `;

    return new Map(rows.map((r) => [r.id, r]));
  }

  /**
   * Attach locationPoint and locationArea to an activity object.
   */
  private async withLocation<T extends { id: string }>(
    activity: T,
  ): Promise<T & { locationPoint: unknown; locationArea: unknown }> {
    const map = await this.fetchSpatialMap([activity.id]);
    const spatial = map.get(activity.id);
    return {
      ...activity,
      locationPoint: spatial?.point ?? null,
      locationArea: spatial?.area ?? null,
    };
  }

  /**
   * Attach location fields to a list of activities (batch query).
   */
  private async withLocationList<T extends { id: string }>(
    activities: T[],
  ): Promise<Array<T & { locationPoint: unknown; locationArea: unknown }>> {
    if (activities.length === 0) return [];
    const map = await this.fetchSpatialMap(activities.map((a) => a.id));
    return activities.map((a) => ({
      ...a,
      locationPoint: map.get(a.id)?.point ?? null,
      locationArea: map.get(a.id)?.area ?? null,
    }));
  }

  /**
   * Apply location fields via raw SQL (Prisma can't write geography/geometry).
   *
   * Semantics: `location === undefined` means "leave location untouched".
   * A `location` object with no point/area clears the respective field.
   */
  private async applyLocation(
    activityId: string,
    location?: LocationDto | null,
  ): Promise<void> {
    if (location === undefined) return;

    // ── Point ──────────────────────────────────────────────
    if (location && location.point) {
      const [lng, lat] = location.point.coordinates;
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        throw new BadRequestException('Invalid point coordinates.');
      }
      await this.prisma.$executeRaw`
        UPDATE "Activity"
        SET "locationPoint" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        WHERE id = ${activityId}::uuid
      `;
    } else {
      await this.prisma.$executeRaw`
        UPDATE "Activity" SET "locationPoint" = NULL WHERE id = ${activityId}::uuid
      `;
    }

    // ── Area ───────────────────────────────────────────────
    if (location && location.area) {
      this.assertValidArea(location.area);
      // Accept Polygon OR MultiPolygon, force SRID 4326, normalize to MultiPolygon.
      const json = JSON.stringify(location.area);
      await this.prisma.$executeRaw`
        UPDATE "Activity"
        SET "locationArea" = ST_Multi(
          ST_SetSRID(ST_GeomFromGeoJSON(${json}), 4326)
        )::geometry(MultiPolygon, 4326)
        WHERE id = ${activityId}::uuid
      `;
    } else {
      await this.prisma.$executeRaw`
        UPDATE "Activity" SET "locationArea" = NULL WHERE id = ${activityId}::uuid
      `;
    }
  }

  /**
   * Reject degenerate/non-polygon areas before hitting Postgres so the
   * client gets a clean 400 instead of a raw DB error.
   */
  private assertValidArea(area: unknown): void {
    const geom = area as { type?: string; coordinates?: unknown };
    const type = geom?.type;
    if (type !== 'Polygon' && type !== 'MultiPolygon') {
      throw new BadRequestException(
        'Area must be a GeoJSON Polygon or MultiPolygon.',
      );
    }
    const coords = geom.coordinates;
    if (!Array.isArray(coords) || coords.length === 0) {
      throw new BadRequestException('Area has no coordinates.');
    }
  }

  /**
   * Validate location ward belongs to the campaign.
   */
  private async assertLocationWard(
    campaignId: string,
    location?: LocationDto | null,
  ): Promise<void> {
    if (!location?.wardId) return;
    const ward = await this.prisma.campaignWard.findFirst({
      where: { campaignId, wardId: location.wardId },
    });
    if (!ward) {
      throw new BadRequestException('Ward is not part of this campaign.');
    }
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

    if (startsAt && Number.isNaN(startsAt.getTime())) {
      throw new BadRequestException('Invalid activity start date');
    }

    if (endsAt && Number.isNaN(endsAt.getTime())) {
      throw new BadRequestException('Invalid activity end date');
    }

    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException(
        'Activity end time must be later than its start time',
      );
    }

    await this.assertLocationWard(campaignId, dto.location);

    const activity = await this.prisma.$transaction(async (tx) => {
      const created = await tx.activity.create({
        data: {
          campaignId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          pollingCentreId,
          startsAt,
          endsAt,
          wardId: dto.location?.wardId ?? null,
          constituencyId: dto.location?.constituencyId ?? null,
        },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: { select: { name: true } },
            },
          },
          ward: { select: { id: true, name: true, code: true } },
          constituency: { select: { id: true, name: true } },
          assignments: {
            include: {
              personnel: {
                select: { id: true, fullName: true, phone: true },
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
          entityId: created.id,
          after: {
            title: created.title,
            description: created.description,
            status: created.status,
            pollingCentreId: created.pollingCentreId,
            wardId: created.wardId,
            constituencyId: created.constituencyId,
            startsAt: created.startsAt?.toISOString() ?? null,
            endsAt: created.endsAt?.toISOString() ?? null,
            hasPoint: !!dto.location?.point,
            hasArea: !!dto.location?.area,
          },
        },
      });

      return created;
    });

    // Apply spatial fields outside the transaction (raw SQL is safe post-commit)
    await this.applyLocation(activity.id, dto.location);

    return this.withLocation(activity);
  }

  /**
   * Update an activity (title, description, dates, ward, location).
   * Status changes go through `updateStatus`.
   */
  async update(
    userId: string,
    campaignId: string,
    activityId: string,
    dto: UpdateActivityDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.update',
    );

    const activity = await this.prisma.activity.findFirst({
      where: { id: activityId, campaignId, deletedAt: null },
    });

    if (!activity) {
      throw new NotFoundException(
        'Active activity not found in this campaign',
      );
    }

    const startsAt =
      dto.startsAt === undefined
        ? undefined
        : dto.startsAt
          ? new Date(dto.startsAt)
          : null;
    const endsAt =
      dto.endsAt === undefined
        ? undefined
        : dto.endsAt
          ? new Date(dto.endsAt)
          : null;

    const effectiveStart = startsAt === undefined ? activity.startsAt : startsAt;
    const effectiveEnd = endsAt === undefined ? activity.endsAt : endsAt;

    if (effectiveStart && effectiveEnd && effectiveEnd.getTime() <= effectiveStart.getTime()) {
      throw new BadRequestException(
        'Activity end time must be later than its start time',
      );
    }

    await this.assertLocationWard(campaignId, dto.location);

    const updated = await this.prisma.activity.update({
      where: { id: activityId },
      data: {
        title: dto.title?.trim(),
        description:
          dto.description === undefined
            ? undefined
            : dto.description?.trim() || null,
        pollingCentreId:
          dto.pollingCentreId === undefined
            ? undefined
            : dto.pollingCentreId?.trim() || null,
        startsAt,
        endsAt,
        wardId:
          dto.location === undefined
            ? undefined
            : dto.location?.wardId ?? null,
        constituencyId:
          dto.location === undefined
            ? undefined
            : dto.location?.constituencyId ?? null,
      },
      include: {
        pollingCentre: {
          select: {
            id: true,
            name: true,
            ward: { select: { name: true } },
          },
        },
        ward: { select: { id: true, name: true, code: true } },
        constituency: { select: { id: true, name: true } },
        assignments: {
          include: {
            personnel: {
              select: { id: true, fullName: true, phone: true },
            },
            attendance: true,
          },
        },
      },
    });

    if (dto.location !== undefined) {
      await this.applyLocation(activityId, dto.location);
    }

    await this.prisma.campaignAuditEvent.create({
      data: {
        campaignId,
        actorUserId: userId,
        action: 'ACTIVITY_UPDATED',
        entityType: 'Activity',
        entityId: activityId,
        before: {
          title: activity.title,
          description: activity.description,
          wardId: activity.wardId,
        },
        after: {
          title: updated.title,
          description: updated.description,
          wardId: updated.wardId,
        },
      },
    });

    return this.withLocation(updated);
  }

  /**
   * Return active, non-deleted campaign activities.
   */
  async findAll(userId: string, campaignId: string) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.view',
    );

    const activities = await this.prisma.activity.findMany({
      where: { campaignId, deletedAt: null },
      include: {
        pollingCentre: {
          select: {
            id: true,
            name: true,
            ward: { select: { name: true } },
          },
        },
        ward: { select: { id: true, name: true, code: true } },
        constituency: { select: { id: true, name: true } },
        assignments: {
          include: {
            personnel: {
              select: { id: true, fullName: true, phone: true },
            },
            attendance: true,
          },
        },
      },
      orderBy: { startsAt: 'desc' },
    });

    return this.withLocationList(activities);
  }

  /**
   * Return soft-deleted campaign activities.
   */
  async findDeleted(userId: string, campaignId: string) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.restore',
    );

    const activities = await this.prisma.activity.findMany({
      where: { campaignId, deletedAt: { not: null } },
      include: {
        pollingCentre: {
          select: {
            id: true,
            name: true,
            ward: { select: { name: true } },
          },
        },
        ward: { select: { id: true, name: true, code: true } },
        constituency: { select: { id: true, name: true } },
        assignments: {
          include: {
            personnel: {
              select: { id: true, fullName: true, phone: true },
            },
            attendance: true,
          },
        },
      },
      orderBy: { deletedAt: 'desc' },
    });

    return this.withLocationList(activities);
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

    const allowedStatuses = ['PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED'];

    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException(
        `Status must be one of: ${allowedStatuses.join(', ')}`,
      );
    }

    const activity = await this.prisma.activity.findFirst({
      where: { id: activityId, campaignId, deletedAt: null },
    });

    if (!activity) {
      throw new NotFoundException(
        'Active activity not found in this campaign',
      );
    }

    if (activity.status === status) {
      return this.withLocation(activity);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.activity.update({
        where: { id: activityId },
        data: { status },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: { select: { name: true } },
            },
          },
          ward: { select: { id: true, name: true, code: true } },
          constituency: { select: { id: true, name: true } },
          assignments: {
            include: {
              personnel: {
                select: { id: true, fullName: true, phone: true },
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
          before: { status: activity.status },
          after: { status: updated.status },
        },
      });

      return this.withLocation(updated);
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
        where: { id: activityId, campaignId, deletedAt: null },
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

    const existing = await this.prisma.activityAssignment.findUnique({
      where: {
        activityId_personnelId: { activityId, personnelId },
      },
    });

    if (existing) {
      throw new ConflictException(
        'This personnel member is already assigned to the activity',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.activityAssignment.create({
        data: { activityId, personnelId },
        include: {
          personnel: {
            select: { id: true, fullName: true, phone: true },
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

    const assignment = await this.prisma.activityAssignment.findFirst({
      where: {
        activityId,
        personnelId,
        activity: { campaignId, deletedAt: null },
      },
    });

    if (!assignment) {
      throw new NotFoundException(
        'Activity assignment not found in this campaign',
      );
    }

    const attendance = await this.prisma.attendance.findUnique({
      where: { assignmentId: assignment.id },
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
          before: { activityId, personnelId },
        },
      });

      await tx.activityAssignment.delete({ where: { id: assignment.id } });
    });

    return { message: 'Personnel unassigned successfully' };
  }

  /**
   * Soft-delete an activity.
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
      where: { id: activityId, campaignId, deletedAt: null },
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
        where: { id: activityId },
        data: { deletedAt, deletedBy: userId, deletionReason },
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
   */
  async restore(userId: string, campaignId: string, activityId: string) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'activities.restore',
    );

    const activity = await this.prisma.activity.findFirst({
      where: { id: activityId, campaignId, deletedAt: { not: null } },
    });

    if (!activity) {
      throw new NotFoundException(
        'Deleted activity not found in this campaign',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const restored = await tx.activity.update({
        where: { id: activityId },
        data: { deletedAt: null, deletedBy: null, deletionReason: null },
        include: {
          pollingCentre: {
            select: {
              id: true,
              name: true,
              ward: { select: { name: true } },
            },
          },
          ward: { select: { id: true, name: true, code: true } },
          constituency: { select: { id: true, name: true } },
          assignments: {
            include: {
              personnel: {
                select: { id: true, fullName: true, phone: true },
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
        activity: await this.withLocation(restored),
      };
    });
  }
}
