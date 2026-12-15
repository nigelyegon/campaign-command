export type CalendarEventKind = "task" | "activity";

export type CalendarAssignee =
  | { kind: "personnel"; id: string; name: string; status: string }
  | { kind: "team"; id: string; name: string; memberCount: number };

export type CalendarEvent = {
  id: string;
  kind: CalendarEventKind;
  title: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  campaign: { id: string; name: string };
  assignees: CalendarAssignee[];
  href: string;
  wardName: string | null;
  activityTitle: string | null;
};

export type CalendarView = "month" | "week";

export type CalendarFilters = {
  campaignId: string;
  personnelId: string;
  teamId: string;
};

export type CalendarEventResponse = { events: CalendarEvent[] };

export type CampaignOption = { id: string; name: string };
export type PersonnelOption = { id: string; fullName: string; status: string };
export type TeamOption = { id: string; name: string; status: string };
export type WardOption = { id: string; name: string; code?: string };
export type ActivityOption = { id: string; title: string; status: string };
export type PollingCentreOption = { id: string; name: string };
export type { LocationValue } from "@/components/field-operations/map-types";
