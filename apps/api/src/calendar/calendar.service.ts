import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CampaignPermissionsService } from "../campaign-access/campaign-permissions.service";
import { CalendarQueryDto } from "./dto/calendar-query.dto";

type CalendarEvent = {
  id: string;
  kind: "task" | "activity";
  title: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  campaign: { id: string; name: string };
  assignees: Array<
    | { kind: "personnel"; id: string; name: string; status: string }
    | { kind: "team"; id: string; name: string; memberCount: number }
  >;
  href: string;
  wardName: string | null;
  activityTitle: string | null;
};

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CampaignPermissionsService,
  ) {}

  async getEvents(query: CalendarQueryDto, userId: string) {
    const from = new Date(query.from);
    const to = new Date(query.to);

    // 1. Resolve campaigns the user can see
    let campaignIds: string[];
    if (query.campaignId) {
      await this.access.assertHasPermission(userId, query.campaignId, "campaign.view");
      campaignIds = [query.campaignId];
    } else {
      const memberships = await this.prisma.membership.findMany({
        where: { userId, status: "ACTIVE" },
        select: { campaignId: true },
      });
      campaignIds = memberships.map((m) => m.campaignId);
    }

    if (campaignIds.length === 0) return { events: [] };

    // 2. Tasks with dueAt in range
    const taskWhere: any = {
      campaignId: { in: campaignIds },
      deletedAt: null,
      dueAt: { gte: from, lte: to },
    };
    if (query.personnelId) {
      taskWhere.assignments = { some: { personnelId: query.personnelId } };
    } else if (query.teamId) {
      taskWhere.assignments = { some: { teamId: query.teamId } };
    }

    const tasks = await this.prisma.task.findMany({
      where: taskWhere,
      select: {
        id: true, title: true, status: true, dueAt: true, wardId: true,
        campaignId: true,
        campaign: { select: { id: true, name: true } },
        ward: { select: { name: true } },
        activity: { select: { title: true } },
        assignments: {
          select: {
            targetType: true,
            personnelId: true,
            teamId: true,
            personnel: { select: { id: true, fullName: true, status: true } },
            team: {
              select: {
                id: true, name: true,
                _count: { select: { memberships: { where: { leftAt: null } } } },
              },
            },
          },
        },
      },
    });

    // 3. Activities with startsAt in range
    const activityWhere: any = {
      campaignId: { in: campaignIds },
      deletedAt: null,
      startsAt: { gte: from, lte: to },
    };
    if (query.personnelId) {
      activityWhere.assignments = { some: { personnelId: query.personnelId } };
    }

    const activities = await this.prisma.activity.findMany({
      where: activityWhere,
      select: {
        id: true, title: true, status: true, startsAt: true, endsAt: true,
        wardId: true, campaignId: true,
        campaign: { select: { id: true, name: true } },
        ward: { select: { name: true } },
        assignments: {
          select: {
            personnel: { select: { id: true, fullName: true, status: true } },
          },
        },
      },
    });

    // 4. Build event objects
    const events: CalendarEvent[] = [];

    for (const t of tasks) {
      if (!t.dueAt) continue;
      const allDay = isMidnightUTC(t.dueAt);
      events.push({
        id: `task:${t.id}`,
        kind: "task",
        title: t.title,
        status: t.status,
        startsAt: t.dueAt.toISOString(),
        endsAt: null,
        allDay,
        campaign: { id: t.campaign.id, name: t.campaign.name },
        assignees: t.assignments.map((a) =>
          a.targetType === "PERSONNEL" && a.personnel
            ? { kind: "personnel" as const, id: a.personnel.id, name: a.personnel.fullName, status: a.personnel.status }
            : a.team
              ? { kind: "team" as const, id: a.team.id, name: a.team.name, memberCount: a.team._count.memberships }
              : null,
        ).filter(Boolean) as CalendarEvent["assignees"],
        href: `/dashboard/campaigns/${t.campaignId}/tasks/${t.id}`,
        wardName: t.ward?.name ?? null,
        activityTitle: t.activity?.title ?? null,
      });
    }

    for (const a of activities) {
      if (!a.startsAt) continue;
      const allDay = isMidnightUTC(a.startsAt) && (!a.endsAt || isMidnightUTC(a.endsAt));
      events.push({
        id: `activity:${a.id}`,
        kind: "activity",
        title: a.title,
        status: a.status,
        startsAt: a.startsAt.toISOString(),
        endsAt: a.endsAt?.toISOString() ?? null,
        allDay,
        campaign: { id: a.campaign.id, name: a.campaign.name },
        assignees: a.assignments.map((x) => ({
          kind: "personnel" as const,
          id: x.personnel.id,
          name: x.personnel.fullName,
          status: x.personnel.status,
        })),
        href: `/dashboard/campaigns/${a.campaignId}/activities`,
        wardName: a.ward?.name ?? null,
        activityTitle: null,
      });
    }

    return { events };
  }
}

function isMidnightUTC(d: Date): boolean {
  return d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
}