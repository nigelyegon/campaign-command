export type GeoJSONPoint = {
  type: "Point";
  coordinates: [number, number]; // [lng, lat]
};

export type GeoJSONMultiPolygon = {
  type: "MultiPolygon";
  coordinates: number[][][][];
};

// ─── Field operations map data ───────────────────────────────────

export type MapPollingCentre = {
  id: string;
  code: string;
  name: string;
  location: GeoJSONPoint | null;
  activityCount: number;
  taskCount: number;
};

export type MapWard = {
  id: string;
  name: string;
  code: string;
  boundary: GeoJSONMultiPolygon | null;
  personnelCount: number;
  activePersonnelCount: number;
  activityCount: number;
  taskCount: number;
  registeredVoters?: number | null;
  pollingCentres: MapPollingCentre[];
};

export type LocatedTask = {
  id: string;
  title: string;
  status: string;
  wardId: string | null;
  wardName: string | null;
  point: GeoJSONPoint | null;
  area: GeoJSONMultiPolygon | null;
};

export type LocatedActivity = {
  id: string;
  title: string;
  status: string;
  wardId: string | null;
  wardName: string | null;
  point: GeoJSONPoint | null;
  area: GeoJSONMultiPolygon | null;
};

export type MapData = {
  campaign: { id: string; name: string; constituencyId: string | null } | null;
  wards: MapWard[];
  locatedTasks: LocatedTask[];
  locatedActivities: LocatedActivity[];
  unplaced: { activities: number; tasks: number };
};

// ─── Location picker value ───────────────────────────────────────

export type LocationValue = {
  wardId?: string;
  constituencyId?: string;
  point?: GeoJSONPoint;
  area?: GeoJSONMultiPolygon;
};

// ─── Task / Activity types (existing) ───────────────────────────

export type TaskStatus =
  | "DRAFT"
  | "OPEN"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "VERIFIED"
  | "CANCELLED";

export type AssignmentTargetType = "PERSONNEL" | "TEAM";

export type FieldReportStatus = "SUBMITTED" | "VERIFIED" | "REJECTED";

export type TaskActivityRef = {
  id: string;
  title: string;
  deletedAt?: string | null;
};

export type TaskPersonnelRef = { id: string; fullName: string };

export type TaskTeamRef = { id: string; name: string };

export type TaskWardRef = { id: string; name: string; code?: string };

export type TaskConstituencyRef = { id: string; name: string };

export type FieldReport = {
  id: string;
  campaignId: string;
  assignmentId: string;
  submittedById: string;
  summary: string;
  evidenceUrls: string[];
  status: FieldReportStatus;
  verifiedById: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

export type TaskAssignment = {
  id: string;
  taskId: string;
  targetType: AssignmentTargetType;
  personnelId: string | null;
  teamId: string | null;
  assignedById: string;
  status: TaskStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  personnel?: TaskPersonnelRef | null;
  team?: TaskTeamRef | null;
  reports?: FieldReport[];
};

export type Task = {
  id: string;
  campaignId: string;
  activityId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  dueAt: string | null;
  createdById: string;
  wardId: string | null;
  constituencyId: string | null;
  deletedAt: string | null;
  deletedById: string | null;
  deletionReason: string | null;
  createdAt: string;
  updatedAt: string;
  activity?: TaskActivityRef | null;
  ward?: TaskWardRef | null;
  constituency?: TaskConstituencyRef | null;
  locationPoint?: GeoJSONPoint | null;
  locationArea?: GeoJSONMultiPolygon | null;
  assignments: TaskAssignment[];
};

// ─── Form values ─────────────────────────────────────────────────

export type TaskFormValues = {
  title: string;
  description: string;
  activityId: string;
  dueAt: string;
  location: LocationValue | null;
};

export type AssignTaskValues = {
  targetType: AssignmentTargetType;
  personnelId?: string;
  teamId?: string;
};

export type SubmitFieldReportValues = {
  summary: string;
  evidenceUrls: string[];
};

export type VerifyFieldReportValues = {
  status: "VERIFIED" | "REJECTED";
};

export type CampaignPermissionsResponse = {
  campaignId: string;
  permissions: string[];
};

export type PersonnelOption = {
  id: string;
  fullName: string;
  status: string;
};

export type TeamOption = { id: string; name: string; status: string };

export type ActivityOption = { id: string; title: string; status: string };