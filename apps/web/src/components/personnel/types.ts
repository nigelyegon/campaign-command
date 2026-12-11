
export type Campaign = {
  id: string;
  name: string;
  status: string;
  constituencyId?: string | null;
  wardId?: string | null;
  constituency?: {
    name: string;
  } | null;
  ward?: {
    name: string;
  } | null;
};

export type Ward = {
  id: string;
  name: string;
};

export type PersonnelStatus = "ACTIVE" | "INACTIVE";

export type TeamMembership = {
  id: string;
  joinedAt: string;
  team: {
    id: string;
    name: string;
    status: string;
  };
};

export type Team = {
  id: string;
  name: string;
  description?: string | null;
  status: string;
};

export type CampaignPermissionsResponse = {
  campaignId: string;
  permissions: string[];
};

export type Personnel = {
  id: string;
  fullName: string;
  phone: string | null;
  status: PersonnelStatus;
  ward: Ward | null;
  wardId?: string | null;
  teamMemberships?: TeamMembership[];
  deletedAt?: string | null;
  deletionReason?: string | null;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PersonnelResponse = {
  data: Personnel[];
  pagination: Pagination;
};

export type TeamResponse = {
  data: Team[];
  pagination: Pagination;
};

export type PersonnelFormValues = {
  fullName: string;
  phone: string;
  wardId: string;
};

export type PersonnelFilters = {
  search: string;
  status: string;
  wardId: string;
  teamId: string;
};

export const EMPTY_PAGINATION: Pagination = {
  page: 1,
  limit: 25,
  total: 0,
  totalPages: 0,
};
