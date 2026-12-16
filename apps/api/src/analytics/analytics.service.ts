import { Injectable } from '@nestjs/common';
import {
    FieldReportStatus,
    Prisma,
    TaskStatus,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

interface Range {
    from?: Date;
    to?: Date;
}

function parseRange(from?: string, to?: string): Range {
    return {
        from: from ? new Date(from) : undefined,
        to: to ? new Date(to) : undefined,
    };
}

function rangeWhere(range: Range): { gte?: Date; lte?: Date } | undefined {
    if (!range.from && !range.to) return undefined;
    const w: { gte?: Date; lte?: Date } = {};
    if (range.from) w.gte = range.from;
    if (range.to) w.lte = range.to;
    return w;
}

function countOf(row: { _count?: unknown }): number {
    const c = row._count;
    if (typeof c === 'object' && c !== null && '_all' in c) {
        const all = (c as { _all?: unknown })._all;
        return typeof all === 'number' ? all : 0;
    }
    return 0;
}

@Injectable()
export class AnalyticsService {
    constructor(private readonly prisma: PrismaService) { }

    // ─── Overview ────────────────────────────────────────────
    async overview(campaignId: string, from?: string, to?: string) {
        const range = parseRange(from, to);
        const createdAt = rangeWhere(range);

        const taskWhere: Prisma.TaskWhereInput = {
            campaignId,
            deletedAt: null,
            ...(createdAt ? { createdAt } : {}),
        };
        const activityWhere: Prisma.ActivityWhereInput = {
            campaignId,
            deletedAt: null,
            ...(createdAt ? { createdAt } : {}),
        };
        const reportWhere: Prisma.FieldReportWhereInput = {
            assignment: { task: { campaignId, deletedAt: null } },
            ...(createdAt ? { createdAt } : {}),
        };

        const [
            tasksByStatus,
            activitiesByStatus,
            reportsByStatus,
            activePersonnel,
            activeTeams,
            wardsCovered,
        ] = await this.prisma.$transaction([
            this.prisma.task.groupBy({
                by: ['status'],
                where: taskWhere,
                _count: { _all: true },
                orderBy: { status: 'asc' },
            }),
            this.prisma.activity.groupBy({
                by: ['status'],
                where: activityWhere,
                _count: { _all: true },
                orderBy: { status: 'asc' },
            }),
            this.prisma.fieldReport.groupBy({
                by: ['status'],
                where: reportWhere,
                _count: { _all: true },
                orderBy: { status: 'asc' },
            }),
            this.prisma.personnel.count({
                where: { campaignId, status: 'ACTIVE', deletedAt: null },
            }),
            this.prisma.team.count({
                where: { campaignId, status: 'ACTIVE', deletedAt: null },
            }),
            this.prisma.campaignWard.count({ where: { campaignId } }),
        ]);

        const sumByStatus = (
            rows: Array<{ status: string; _count?: unknown }>,
        ): Record<string, number> => {
            const out: Record<string, number> = {};
            for (const r of rows) out[r.status] = countOf(r);
            return out;
        };

        const taskStatusMap = sumByStatus(tasksByStatus);
        const reportStatusMap = sumByStatus(reportsByStatus);

        const totalTasks = tasksByStatus.reduce((s, r) => s + countOf(r), 0);
        const completedTasks = taskStatusMap[TaskStatus.VERIFIED] ?? 0;
        const totalReports = reportsByStatus.reduce((s, r) => s + countOf(r), 0);
        const verifiedReports = reportStatusMap[FieldReportStatus.VERIFIED] ?? 0;

        return {
            campaignId,
            range: {
                from: range.from?.toISOString() ?? null,
                to: range.to?.toISOString() ?? null,
            },
            tasks: {
                total: totalTasks,
                byStatus: taskStatusMap,
                completionRate:
                    totalTasks > 0
                        ? Math.round((completedTasks / totalTasks) * 100) / 100
                        : 0,
            },
            activities: {
                byStatus: sumByStatus(activitiesByStatus),
            },
            reports: {
                total: totalReports,
                byStatus: reportStatusMap,
                verificationRate:
                    totalReports > 0
                        ? Math.round((verifiedReports / totalReports) * 100) / 100
                        : 0,
            },
            personnel: { active: activePersonnel },
            teams: { active: activeTeams },
            wardsCovered,
        };
    }

    // ─── Tasks by status ─────────────────────────────────────
    async tasksByStatus(campaignId: string, from?: string, to?: string) {
        const range = parseRange(from, to);
        const createdAt = rangeWhere(range);

        const rows = await this.prisma.task.groupBy({
            by: ['status'],
            where: {
                campaignId,
                deletedAt: null,
                ...(createdAt ? { createdAt } : {}),
            },
            _count: { _all: true },
            orderBy: { status: 'asc' },
        });

        return rows.map((r) => ({ status: r.status, count: countOf(r) }));
    }

    // ─── Activities by ward ──────────────────────────────────
    async activitiesByWard(campaignId: string, from?: string, to?: string) {
        const range = parseRange(from, to);
        const createdAt = rangeWhere(range);

        const rows = await this.prisma.activity.groupBy({
            by: ['wardId'],
            where: {
                campaignId,
                deletedAt: null,
                ...(createdAt ? { createdAt } : {}),
            },
            _count: { _all: true },
            orderBy: { wardId: 'asc' },
        });

        const wardIds = rows
            .map((r) => r.wardId)
            .filter((id): id is string => Boolean(id));

        const wards = wardIds.length
            ? await this.prisma.ward.findMany({
                where: { id: { in: wardIds } },
                select: { id: true, name: true, code: true },
            })
            : [];
        const wardMap = new Map(wards.map((w) => [w.id, w]));

        return rows
            .map((r) => ({
                wardId: r.wardId,
                wardName: r.wardId ? wardMap.get(r.wardId)?.name ?? null : null,
                wardCode: r.wardId ? wardMap.get(r.wardId)?.code ?? null : null,
                count: countOf(r),
            }))
            .sort((a, b) => b.count - a.count);
    }

    // ─── Personnel workload ──────────────────────────────────
    async personnelWorkload(
        campaignId: string,
        from?: string,
        to?: string,
        limit = 10,
    ) {
        const range = parseRange(from, to);
        const createdAt = rangeWhere(range);

        const assignments = await this.prisma.taskAssignment.groupBy({
            by: ['personnelId'],
            where: {
                task: { campaignId, deletedAt: null },
                targetType: 'PERSONNEL',
                personnelId: { not: null },
                ...(createdAt ? { createdAt } : {}),
            },
            _count: { _all: true },
            orderBy: { personnelId: 'asc' },
            take: limit,
        });

        const personnelIds = assignments
            .map((a) => a.personnelId)
            .filter((id): id is string => Boolean(id));

        if (personnelIds.length === 0) return [];

        const [people, verifiedCounts] = await Promise.all([
            this.prisma.personnel.findMany({
                where: { id: { in: personnelIds } },
                select: { id: true, fullName: true, phone: true },
            }),
            this.prisma.taskAssignment.groupBy({
                by: ['personnelId'],
                where: {
                    task: {
                        campaignId,
                        deletedAt: null,
                        status: TaskStatus.VERIFIED,
                    },
                    targetType: 'PERSONNEL',
                    personnelId: { in: personnelIds },
                    ...(createdAt ? { createdAt } : {}),
                },
                _count: { _all: true },
                orderBy: { personnelId: 'asc' },
            }),
        ]);

        const personMap = new Map(people.map((p) => [p.id, p]));
        const verifiedMap = new Map<string, number>();
        for (const v of verifiedCounts) {
            if (v.personnelId) verifiedMap.set(v.personnelId, countOf(v));
        }

        return assignments
            .map((a) => {
                const person = a.personnelId ? personMap.get(a.personnelId) : null;
                return {
                    personnelId: a.personnelId,
                    fullName: person?.fullName ?? null,
                    phone: person?.phone ?? null,
                    assignedTasks: countOf(a),
                    verifiedTasks:
                        (a.personnelId && verifiedMap.get(a.personnelId)) ?? 0,
                };
            })
            .sort((a, b) => b.assignedTasks - a.assignedTasks);
    }

    // ─── Reports by status ───────────────────────────────────
    async reportsByStatus(campaignId: string, from?: string, to?: string) {
        const range = parseRange(from, to);
        const createdAt = rangeWhere(range);

        const rows = await this.prisma.fieldReport.groupBy({
            by: ['status'],
            where: {
                assignment: { task: { campaignId, deletedAt: null } },
                ...(createdAt ? { createdAt } : {}),
            },
            _count: { _all: true },
            orderBy: { status: 'asc' },
        });

        return rows.map((r) => ({ status: r.status, count: countOf(r) }));
    }

    // ─── Trends ──────────────────────────────────────────────
    async trends(
        campaignId: string,
        from?: string,
        to?: string,
        granularity: 'day' | 'week' | 'month' = 'day',
    ) {
        const toDate = to ? new Date(to) : new Date();
        const fromDate = from
            ? new Date(from)
            : new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);

        const unit = granularity;

        const [taskRows, activityRows, reportRows] = await Promise.all([
            this.prisma.$queryRaw<Array<{ bucket: Date; count: bigint }>>`
        SELECT date_trunc(${unit}, "createdAt") AS bucket,
               COUNT(*)::bigint AS count
        FROM "Task"
        WHERE "campaignId" = ${campaignId}::uuid
          AND "deletedAt" IS NULL
          AND "createdAt" >= ${fromDate}
          AND "createdAt" <= ${toDate}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
            this.prisma.$queryRaw<Array<{ bucket: Date; count: bigint }>>`
        SELECT date_trunc(${unit}, "createdAt") AS bucket,
               COUNT(*)::bigint AS count
        FROM "Activity"
        WHERE "campaignId" = ${campaignId}::uuid
          AND "deletedAt" IS NULL
          AND "createdAt" >= ${fromDate}
          AND "createdAt" <= ${toDate}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
            this.prisma.$queryRaw<Array<{ bucket: Date; count: bigint }>>`
        SELECT date_trunc(${unit}, fr."createdAt") AS bucket,
               COUNT(*)::bigint AS count
        FROM "FieldReport" fr
        JOIN "TaskAssignment" ta ON ta.id = fr."assignmentId"
        JOIN "Task" t ON t.id = ta."taskId"
        WHERE t."campaignId" = ${campaignId}::uuid
          AND t."deletedAt" IS NULL
          AND fr."createdAt" >= ${fromDate}
          AND fr."createdAt" <= ${toDate}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
        ]);

        const bucketKey = (d: Date) => d.toISOString();
        const buckets = new Map<
            string,
            { bucket: string; tasks: number; activities: number; reports: number }
        >();

        const get = (b: Date) => {
            const key = bucketKey(b);
            let entry = buckets.get(key);
            if (!entry) {
                entry = { bucket: key, tasks: 0, activities: 0, reports: 0 };
                buckets.set(key, entry);
            }
            return entry;
        };

        for (const r of taskRows) get(r.bucket).tasks = Number(r.count);
        for (const r of activityRows) get(r.bucket).activities = Number(r.count);
        for (const r of reportRows) get(r.bucket).reports = Number(r.count);

        return {
            campaignId,
            granularity,
            range: {
                from: fromDate.toISOString(),
                to: toDate.toISOString(),
            },
            series: [...buckets.values()].sort((a, b) =>
                a.bucket.localeCompare(b.bucket),
            ),
        };
    }
}
