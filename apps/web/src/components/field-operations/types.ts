// ─── Enums (mirror Prisma) ───────────────────────────────────────

export type TaskStatus =
  | "DRAFT"
  | "OPEN"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "VERIFIED"
  | "CANCELLED";

export type AssignmentTargetType = "PERSONNEL" | "TEAM";

export type FieldReportStatus = "SUBMITTED" | "VERIFIED" | "REJECTED";

// ─── Core shapes ─────────────────────────────────────────────────

export type TaskActivityRef = {
  id: string;
  title: string;
  deletedAt?: string | null;
};

export type TaskPersonnelRef = {
  id: string;
  fullName: string;
};

export type TaskTeamRef = {
  id: string;
  name: string;
};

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
  deletedAt: string | null;
  deletedById: string | null;
  deletionReason: string | null;
  createdAt: string;
  updatedAt: string;
  activity?: TaskActivityRef | null;
  assignments: TaskAssignment[];
};

// ─── Requests ────────────────────────────────────────────────────

export type TaskFormValues = {
  title: string;
  description: string;
  activityId: string;
  dueAt: string;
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

// ─── Permission set shape (matches existing personnel module) ────

export type CampaignPermissionsResponse = {
  campaignId: string;
  permissions: string[];
};

// ─── Lookup shapes for selectors ─────────────────────────────────

export type PersonnelOption = {
  id: string;
  fullName: string;
  status: string;
};

export type TeamOption = {
  id: string;
  name: string;
  status: string;
};

export type ActivityOption = {
  id: string;
  title: string;
  status: string;
};