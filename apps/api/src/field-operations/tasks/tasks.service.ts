import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignPermissionsService } from '../../campaign-access/campaign-permissions.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { AssignTaskDto } from './dto/assign-task.dto';
import { LocationDto } from './dto/location.dto';
import {
  AssignmentTargetType,
  Prisma,
  TaskStatus,
} from '@prisma/client';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CampaignPermissionsService,
    private readonly notifications: NotificationsService, 
  ) {}

  // ─── Read ────────────────────────────────────────────────────────

  async list(campaignId: string, userId: string, includeDeleted = false) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.view');

    const tasks = await this.prisma.task.findMany({
      where: {
        campaignId,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      include: {
        activity: { select: { id: true, title: true, deletedAt: true } },
        ward: { select: { id: true, name: true } },
        assignments: {
          include: {
            personnel: { select: { id: true, fullName: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
    });

    if (tasks.length === 0) return [];

    const spatialRows = await this.prisma.$queryRaw<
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
      FROM "Task"
      WHERE id = ANY(${tasks.map((t) => t.id)}::uuid[])
    `;

    const spatialMap = new Map(spatialRows.map((r) => [r.id, r]));

    return tasks.map((t) => ({
      ...t,
      locationPoint: spatialMap.get(t.id)?.point ?? null,
      locationArea: spatialMap.get(t.id)?.area ?? null,
    }));
  }

  async findOne(campaignId: string, taskId: string, userId: string) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.view');

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, campaignId },
      include: {
        activity: { select: { id: true, title: true, deletedAt: true } },
        ward: { select: { id: true, name: true, code: true } },
        constituency: { select: { id: true, name: true } },
        assignments: {
          include: {
            personnel: { select: { id: true, fullName: true } },
            team: { select: { id: true, name: true } },
            reports: true,
          },
        },
      },
    });

    if (!task) throw new NotFoundException('Task not found.');

    const spatial = await this.prisma.$queryRaw<
      Array<{ point: unknown; area: unknown }>
    >`
      SELECT
        CASE WHEN "locationPoint" IS NOT NULL
          THEN ST_AsGeoJSON(ST_Transform("locationPoint"::geometry, 4326))::json
          ELSE NULL
        END AS point,
        CASE WHEN "locationArea" IS NOT NULL
          THEN ST_AsGeoJSON(ST_Transform("locationArea"::geometry, 4326))::json
          ELSE NULL
        END AS area
      FROM "Task"
      WHERE id = ${taskId}::uuid
    `;

    return {
      ...task,
      locationPoint: spatial[0]?.point ?? null,
      locationArea: spatial[0]?.area ?? null,
    };
  }

  // ─── Create ──────────────────────────────────────────────────────

  async create(campaignId: string, userId: string, dto: CreateTaskDto) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.create');

    if (dto.activityId) {
      const activity = await this.prisma.activity.findFirst({
        where: { id: dto.activityId, campaignId },
        select: { id: true, deletedAt: true },
      });
      if (!activity) {
        throw new BadRequestException('Activity does not belong to this campaign.');
      }
      if (activity.deletedAt) {
        throw new BadRequestException('Cannot link a task to a deleted activity.');
      }
    }

    if (dto.location?.wardId) {
      const ward = await this.prisma.campaignWard.findFirst({
        where: { campaignId, wardId: dto.location.wardId },
      });
      if (!ward) {
        throw new BadRequestException('Ward is not part of this campaign.');
      }
    }

    const task = await this.prisma.task.create({
      data: {
        campaignId,
        activityId: dto.activityId ?? null,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        createdById: userId,
        wardId: dto.location?.wardId ?? null,
        constituencyId: dto.location?.constituencyId ?? null,
      },
    });

    await this.applyLocation(task.id, dto.location);

    return this.findOne(campaignId, task.id, userId);
  }

  // ─── Update ──────────────────────────────────────────────────────

  async update(
    campaignId: string,
    taskId: string,
    userId: string,
    dto: UpdateTaskDto,
  ) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.update');

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, campaignId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found.');

    if (dto.activityId !== undefined && dto.activityId !== null) {
      const activity = await this.prisma.activity.findFirst({
        where: { id: dto.activityId, campaignId },
      });
      if (!activity || activity.deletedAt) {
        throw new BadRequestException('Activity is invalid or deleted.');
      }
    }

    if (dto.location?.wardId) {
      const ward = await this.prisma.campaignWard.findFirst({
        where: { campaignId, wardId: dto.location.wardId },
      });
      if (!ward) {
        throw new BadRequestException('Ward is not part of this campaign.');
      }
    }

    await this.prisma.task.update({
      where: { id: taskId },
      data: {
        title: dto.title?.trim(),
        description:
          dto.description === undefined
            ? undefined
            : dto.description?.trim() ?? null,
        activityId: dto.activityId === undefined ? undefined : dto.activityId,
        dueAt:
          dto.dueAt === undefined
            ? undefined
            : dto.dueAt
              ? new Date(dto.dueAt)
              : null,
        status: dto.status,
        wardId:
          dto.location === undefined
            ? undefined
            : dto.location?.wardId ?? null,
        constituencyId:
          dto.location === undefined
            ? undefined
            : dto.location?.constituencyId ?? null,
      },
    });

    if (dto.location !== undefined) {
      await this.applyLocation(taskId, dto.location);
    }

    return this.findOne(campaignId, taskId, userId);
  }

  // ─── Assign / unassign (unchanged) ───────────────────────────────

  async assign(
    campaignId: string,
    taskId: string,
    userId: string,
    dto: AssignTaskDto,
  ) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.assign');

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, campaignId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!task) throw new NotFoundException('Task not found.');
    if (task.status === 'CANCELLED') {
      throw new BadRequestException('Cannot assign a cancelled task.');
    }

    if (dto.targetType === AssignmentTargetType.PERSONNEL) {
      if (!dto.personnelId || dto.teamId) {
        throw new BadRequestException(
          'Personnel assignment requires personnelId and forbids teamId.',
        );
      }
      const person = await this.prisma.personnel.findFirst({
        where: { id: dto.personnelId, campaignId, status: 'ACTIVE' },
      });
      if (!person) {
        throw new BadRequestException(
          'Personnel not found, inactive, or outside this campaign.',
        );
      }
    } else {
      if (!dto.teamId || dto.personnelId) {
        throw new BadRequestException(
          'Team assignment requires teamId and forbids personnelId.',
        );
      }
      const team = await this.prisma.team.findFirst({
        where: {
          id: dto.teamId,
          campaignId,
          status: 'ACTIVE',
          deletedAt: null,
        },
      });
      if (!team) {
        throw new BadRequestException(
          'Team not found, inactive, or outside this campaign.',
        );
      }
    }

    try {
      return await this.prisma.taskAssignment.create({
        data: {
          taskId,
          targetType: dto.targetType,
          personnelId:
            dto.targetType === AssignmentTargetType.PERSONNEL
              ? dto.personnelId!
              : null,
          teamId:
            dto.targetType === AssignmentTargetType.TEAM
              ? dto.teamId!
              : null,
          assignedById: userId,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new BadRequestException('That target is already assigned to this task.');
      }
      throw err;
    }
  }

  async unassign(
    campaignId: string,
    taskId: string,
    assignmentId: string,
    userId: string,
  ) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.assign');

    const assignment = await this.prisma.taskAssignment.findFirst({
      where: { id: assignmentId, taskId, task: { campaignId, deletedAt: null } },
      include: { reports: { select: { id: true } } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found.');

    if (assignment.reports.length > 0) {
      throw new BadRequestException(
        'Cannot remove an assignment that already has field reports. Cancel the task instead.',
      );
    }

    return this.prisma.taskAssignment.delete({ where: { id: assignmentId } });
  }

  // ─── Soft delete / restore (unchanged) ───────────────────────────

  async softDelete(
    campaignId: string,
    taskId: string,
    userId: string,
    reason?: string,
  ) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.delete');

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, campaignId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found.');

    return this.prisma.task.update({
      where: { id: taskId },
      data: {
        deletedAt: new Date(),
        deletedById: userId,
        deletionReason: reason?.trim() || null,
      },
    });
  }

  async restore(campaignId: string, taskId: string, userId: string) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.delete');

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, campaignId, deletedAt: { not: null } },
    });
    if (!task) throw new NotFoundException('Deleted task not found.');

    return this.prisma.task.update({
      where: { id: taskId },
      data: { deletedAt: null, deletedById: null, deletionReason: null },
    });
  }

  // ─── my-tasks (unchanged) ────────────────────────────────────────

  async myTasks(campaignId: string, userId: string) {
    await this.access.assertHasPermission(userId, campaignId, 'tasks.view');

    const personnel = await this.prisma.personnel.findFirst({
      where: { campaignId, userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!personnel) return [];

    const memberships = await this.prisma.teamMembership.findMany({
      where: { personnelId: personnel.id, leftAt: null },
      select: { teamId: true },
    });
    const teamIds = memberships.map((m) => m.teamId);

    const or: Prisma.TaskAssignmentWhereInput[] = [
      { targetType: AssignmentTargetType.PERSONNEL, personnelId: personnel.id },
    ];
    if (teamIds.length > 0) {
      or.push({ targetType: AssignmentTargetType.TEAM, teamId: { in: teamIds } });
    }

    return this.prisma.taskAssignment.findMany({
      where: { task: { campaignId, deletedAt: null }, OR: or },
      include: { task: true, reports: true },
      orderBy: [{ status: 'asc' }, { task: { dueAt: 'asc' } }],
    });
  }

  // ─── Private: location apply ─────────────────────────────────────

  /**
   * Apply location fields via raw SQL (Prisma can't write geography/geometry).
   *
   * Semantics: `location === undefined` means "leave location untouched".
   * A `location` object with no point/area clears the respective field.
   */
  private async applyLocation(
    taskId: string,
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
        UPDATE "Task"
        SET "locationPoint" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        WHERE id = ${taskId}::uuid
      `;
    } else {
      await this.prisma.$executeRaw`
        UPDATE "Task" SET "locationPoint" = NULL WHERE id = ${taskId}::uuid
      `;
    }

    // ── Area ───────────────────────────────────────────────
    if (location && location.area) {
      this.assertValidArea(location.area);
      // Accept Polygon OR MultiPolygon, force SRID 4326, normalize to MultiPolygon.
      const json = JSON.stringify(location.area);
      await this.prisma.$executeRaw`
        UPDATE "Task"
        SET "locationArea" = ST_Multi(
          ST_SetSRID(ST_GeomFromGeoJSON(${json}), 4326)
        )::geometry(MultiPolygon, 4326)
        WHERE id = ${taskId}::uuid
      `;
    } else {
      await this.prisma.$executeRaw`
        UPDATE "Task" SET "locationArea" = NULL WHERE id = ${taskId}::uuid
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
}