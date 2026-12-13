import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignPermissionsService } from '../../campaign-access/campaign-permissions.service';

@Injectable()
export class FieldOperationsMapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CampaignPermissionsService,
  ) {}

  async getMap(campaignId: string, userId: string) {
    await this.access.assertHasPermission(userId, campaignId, 'campaign.view');

    // 1. Fetch campaign with constituency and target wards
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        name: true,
        constituencyId: true,
        wards: {
          select: {
            wardId: true,
            ward: {
              select: {
                id: true,
                name: true,
                code: true,
                constituencyId: true,
                registeredVoters: true,
              },
            },
          },
        },
      },
    });

    if (!campaign) {
      return {
        campaign: null,
        wards: [],
        locatedTasks: [],
        locatedActivities: [],
        unplaced: { activities: 0, tasks: 0 },
      };
    }

    const wardIds = campaign.wards.map((w) => w.wardId);
    if (wardIds.length === 0) {
      return {
        campaign: { id: campaign.id, name: campaign.name },
        wards: [],
        locatedTasks: [],
        locatedActivities: [],
        unplaced: { activities: 0, tasks: 0 },
      };
    }

    // 2. Ward boundaries (from GeographicBoundary table)
    const wardBoundaries = await this.prisma.$queryRaw<
      Array<{ wardId: string; geojson: string }>
    >`
      SELECT
        g."wardId" AS "wardId",
        ST_AsGeoJSON(g.geometry)::text AS geojson
      FROM "GeographicBoundary" g
      WHERE g."wardId" = ANY(${wardIds}::uuid[])
        AND g.level::text = 'WARD'
      ORDER BY g."createdAt" DESC
    `;

    const boundaryMap = new Map<string, any>();
    for (const row of wardBoundaries) {
      if (!boundaryMap.has(row.wardId)) {
        try {
          boundaryMap.set(row.wardId, JSON.parse(row.geojson));
        } catch {
          // skip malformed
        }
      }
    }

    // 3. Polling centres with geography location
    const pollingCentres = await this.prisma.$queryRaw<
      Array<{
        id: string;
        code: string;
        name: string;
        wardId: string;
        lon: number | null;
        lat: number | null;
      }>
    >`
      SELECT
        id,
        code,
        name,
        "wardId",
        CASE WHEN location IS NOT NULL THEN ST_X(location::geometry) END AS lon,
        CASE WHEN location IS NOT NULL THEN ST_Y(location::geometry) END AS lat
      FROM "PollingCentre"
      WHERE "wardId" = ANY(${wardIds}::uuid[])
        AND location IS NOT NULL
    `;

    const pollingCentreIds = pollingCentres.map((p) => p.id);

    // 4. Activities per polling centre (legacy — polling-centre linked)
    const activities = await this.prisma.activity.findMany({
      where: {
        campaignId,
        deletedAt: null,
        pollingCentreId: { in: pollingCentreIds },
      },
      select: { id: true, pollingCentreId: true },
    });
    const activitiesByCentre = new Map<string, string[]>();
    for (const a of activities) {
      if (!a.pollingCentreId) continue;
      const arr = activitiesByCentre.get(a.pollingCentreId) ?? [];
      arr.push(a.id);
      activitiesByCentre.set(a.pollingCentreId, arr);
    }

    // 5. Tasks per polling centre (via linked activity)
    const activityIds = activities.map((a) => a.id);
    const tasks = await this.prisma.task.findMany({
      where: {
        campaignId,
        deletedAt: null,
        activityId: { in: activityIds },
      },
      select: { id: true, activityId: true },
    });
    const tasksByActivity = new Map<string, string[]>();
    for (const t of tasks) {
      if (!t.activityId) continue;
      const arr = tasksByActivity.get(t.activityId) ?? [];
      arr.push(t.id);
      tasksByActivity.set(t.activityId, arr);
    }
    const tasksByCentre = new Map<string, string[]>();
    for (const [centreId, acts] of activitiesByCentre.entries()) {
      const centreTasks: string[] = [];
      for (const actId of acts) {
        centreTasks.push(...(tasksByActivity.get(actId) ?? []));
      }
      tasksByCentre.set(centreId, centreTasks);
    }

    // 6. Personnel per ward
    const personnel = await this.prisma.personnel.findMany({
      where: { campaignId, deletedAt: null, wardId: { in: wardIds } },
      select: { id: true, wardId: true, status: true },
    });
    const personnelByWard = new Map<string, { total: number; active: number }>();
    for (const p of personnel) {
      if (!p.wardId) continue;
      const agg = personnelByWard.get(p.wardId) ?? { total: 0, active: 0 };
      agg.total += 1;
      if (p.status === 'ACTIVE') agg.active += 1;
      personnelByWard.set(p.wardId, agg);
    }

    // 7. Assemble ward summaries
    const wards = campaign.wards.map((cw) => {
      const ward = cw.ward;
      const boundary = boundaryMap.get(ward.id) ?? null;
      const centres = pollingCentres
        .filter((p) => p.wardId === ward.id)
        .map((p) => {
          const acts = activitiesByCentre.get(p.id) ?? [];
          const tsks = tasksByCentre.get(p.id) ?? [];
          return {
            id: p.id,
            code: p.code,
            name: p.name,
            location:
              p.lon != null && p.lat != null
                ? { type: 'Point' as const, coordinates: [p.lon, p.lat] }
                : null,
            activityCount: acts.length,
            taskCount: tsks.length,
          };
        });

      const personnelStats = personnelByWard.get(ward.id) ?? {
        total: 0,
        active: 0,
      };
      const wardActivityCount = centres.reduce((s, c) => s + c.activityCount, 0);
      const wardTaskCount = centres.reduce((s, c) => s + c.taskCount, 0);

      return {
        id: ward.id,
        name: ward.name,
        code: ward.code,
        boundary,
        personnelCount: personnelStats.total,
        activePersonnelCount: personnelStats.active,
        activityCount: wardActivityCount,
        taskCount: wardTaskCount,
        registeredVoters: ward.registeredVoters ?? null, 
        pollingCentres: centres,
      };
    });

    // 8. Located tasks — tasks with their own point or area
    const locatedTasks = await this.prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        status: string;
        wardId: string | null;
        wardName: string | null;
        point: unknown;
        area: unknown;
      }>
    >`
      SELECT
        t.id,
        t.title,
        t.status::text AS status,
        t."wardId",
        w.name AS "wardName",
        CASE WHEN t."locationPoint" IS NOT NULL
          THEN ST_AsGeoJSON(t."locationPoint"::geometry)::json
          ELSE NULL
        END AS point,
        CASE WHEN t."locationArea" IS NOT NULL
          THEN ST_AsGeoJSON(t."locationArea")::json
          ELSE NULL
        END AS area
      FROM "Task" t
      LEFT JOIN "Ward" w ON w.id = t."wardId"
      WHERE t."campaignId" = ${campaignId}::uuid
        AND t."deletedAt" IS NULL
        AND (t."locationPoint" IS NOT NULL OR t."locationArea" IS NOT NULL)
    `;

    // 9. Located activities — activities with their own point or area
    const locatedActivities = await this.prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        status: string;
        wardId: string | null;
        wardName: string | null;
        point: unknown;
        area: unknown;
      }>
    >`
      SELECT
        a.id,
        a.title,
        a.status,
        a."wardId",
        w.name AS "wardName",
        CASE WHEN a."locationPoint" IS NOT NULL
          THEN ST_AsGeoJSON(a."locationPoint"::geometry)::json
          ELSE NULL
        END AS point,
        CASE WHEN a."locationArea" IS NOT NULL
          THEN ST_AsGeoJSON(a."locationArea")::json
          ELSE NULL
        END AS area
      FROM "Activity" a
      LEFT JOIN "Ward" w ON w.id = a."wardId"
      WHERE a."campaignId" = ${campaignId}::uuid
        AND a."deletedAt" IS NULL
        AND (a."locationPoint" IS NOT NULL OR a."locationArea" IS NOT NULL)
    `;

    // 10. Unplaced activities and tasks — anything with no location at all
    const placedActivityIds = new Set([
      ...activities.map((a) => a.id),
      ...locatedActivities.map((a) => a.id),
    ]);
    const allActivities = await this.prisma.activity.count({
      where: { campaignId, deletedAt: null },
    });

    const placedTaskIds = new Set([
      ...tasks.map((t) => t.id),
      ...locatedTasks.map((t) => t.id),
    ]);
    const allTasks = await this.prisma.task.count({
      where: { campaignId, deletedAt: null },
    });

    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        constituencyId: campaign.constituencyId,
      },
      wards,
      locatedTasks,
      locatedActivities,
      unplaced: {
        activities: Math.max(0, allActivities - placedActivityIds.size),
        tasks: Math.max(0, allTasks - placedTaskIds.size),
      },
    };
  }
}