
/**
 * Shared campaign permission catalogue and system-role definitions.
 *
 * Used by both the Prisma seed and live campaign creation.
 *
 * Permissions are global definitions. Their grants are campaign-specific.
 * No default system role receives finance.approve.
 */

export const PERMISSIONS = [
  // Campaign
  ['campaign.view', 'campaign', 'view', 'View campaign workspace'],
  ['campaign.update', 'campaign', 'update', 'Update campaign details'],

  // Personnel
  ['personnel.view', 'personnel', 'view', 'View campaign personnel'],
  ['personnel.create', 'personnel', 'create', 'Create personnel'],
  ['personnel.update', 'personnel', 'update', 'Update personnel'],
  ['personnel.deactivate', 'personnel', 'deactivate', 'Deactivate personnel'],
  ['personnel.delete', 'personnel', 'delete', 'Soft-delete personnel'],
  ['personnel.restore', 'personnel', 'restore', 'Restore deleted personnel'],

  // Teams
  ['teams.view', 'teams', 'view', 'View campaign teams'],
  ['teams.create', 'teams', 'create', 'Create teams'],
  ['teams.update', 'teams', 'update', 'Update teams'],
  ['teams.delete', 'teams', 'delete', 'Soft-delete teams'],

  // Activities
  ['activities.view', 'activities', 'view', 'View activities'],
  ['activities.create', 'activities', 'create', 'Create activities'],
  ['activities.update', 'activities', 'update', 'Update activities'],
  ['activities.delete', 'activities', 'delete', 'Soft-delete activities'],
  ['activities.assign', 'activities', 'assign', 'Assign activities'],
  ['activities.restore', 'activities', 'restore', 'Restore deleted activities'],

  // Tasks
  ['tasks.view', 'tasks', 'view', 'View tasks'],
  ['tasks.create', 'tasks', 'create', 'Create tasks'],
  ['tasks.update', 'tasks', 'update', 'Update tasks'],
  ['tasks.delete', 'tasks', 'delete', 'Soft-delete tasks'],
  ['tasks.assign', 'tasks', 'assign', 'Assign tasks'],

  // Schedule
  ['schedule.view', 'schedule', 'view', 'View campaign schedule'],

  // Field reports
  ['field_reports.view', 'field_reports', 'view', 'View field reports'],
  ['field_reports.submit', 'field_reports', 'submit', 'Submit field reports'],
  ['field_reports.verify', 'field_reports', 'verify', 'Verify field reports'],

  // Performance
  ['performance.view', 'performance', 'view', 'View campaign performance'],

  // Finance
  ['finance.view', 'finance', 'view', 'View campaign finance'],
  ['finance.create', 'finance', 'create', 'Create finance records'],
  ['finance.update', 'finance', 'update', 'Update finance records'],
  ['finance.submit', 'finance', 'submit', 'Submit finance records'],
  ['finance.approve', 'finance', 'approve', 'Approve finance records'],

  // Reporting
  ['reporting.view', 'reporting', 'view', 'View campaign reports'],
  ['reporting.export', 'reporting', 'export', 'Export campaign reports'],

  // Access management
  ['access.roles.view', 'access', 'view_roles', 'View campaign roles'],
  ['access.roles.manage', 'access', 'manage_roles', 'Create and manage campaign roles'],
  ['access.roles.assign', 'access', 'assign_roles', 'Assign campaign roles'],
  ['access.managers.appoint', 'access', 'appoint_managers', 'Appoint campaign managers'],
  ['access.managers.revoke', 'access', 'revoke_managers', 'Revoke campaign managers'],
  ['access.deputies.manage', 'access', 'manage_deputies', 'Appoint and revoke deputy campaign managers'],
  ['access.memberships.view', 'access', 'view_memberships', 'View campaign memberships'],
] as const;

export const SYSTEM_ROLES = [
  {
    key: 'CAMPAIGN_MANAGER',
    name: 'Campaign Manager',
    description: 'Full campaign operational and access management.',
    permissions: [
      'campaign.view',
      'campaign.update',
      'teams.view',
      'teams.create',
      'teams.update',
      'teams.delete',
      'personnel.view',
      'personnel.create',
      'personnel.update',
      'personnel.deactivate',
      'personnel.delete',
      'personnel.restore',
      'activities.view',
      'activities.create',
      'activities.update',
      'activities.delete',
      'activities.assign',
      'activities.restore',
      'tasks.view',
      'tasks.create',
      'tasks.update',
      'tasks.delete',
      'tasks.assign',
      'schedule.view',
      'field_reports.view',
      'field_reports.submit',
      'field_reports.verify',
      'performance.view',
      'finance.view',
      'finance.create',
      'finance.update',
      'finance.submit',
      'reporting.view',
      'reporting.export',
      'access.roles.view',
      'access.roles.manage',
      'access.roles.assign',
      'access.managers.appoint',
      'access.managers.revoke',
      'access.deputies.manage',
      'access.memberships.view',
    ],
  },
  {
    key: 'DEPUTY_CAMPAIGN_MANAGER',
    name: 'Deputy Campaign Manager',
    description:
      'Delegated operational management without authority to appoint or revoke campaign managers.',
    permissions: [
      'campaign.view',
      'personnel.view',
      'personnel.create',
      'personnel.update',
      'personnel.deactivate',
      'personnel.delete',
      'personnel.restore',
      'teams.view',
      'teams.create',
      'teams.update',
      'teams.delete',
      'activities.view',
      'activities.create',
      'activities.update',
      'activities.delete',
      'activities.assign',
      'activities.restore',
      'tasks.view',
      'tasks.create',
      'tasks.update',
      'tasks.delete',
      'tasks.assign',
      'schedule.view',
      'field_reports.view',
      'field_reports.submit',
      'field_reports.verify',
      'performance.view',
      'finance.view',
      'finance.create',
      'finance.update',
      'finance.submit',
      'reporting.view',
      'reporting.export',
      'access.memberships.view',
    ],
  },
  {
    key: 'FIELD_COORDINATOR',
    name: 'Field Coordinator',
    description:
      'Coordinates assigned field teams, activities, tasks and field reporting.',
    permissions: [
      'campaign.view',
      'personnel.view',
      'teams.view',
      'activities.view',
      'activities.create',
      'activities.update',
      'activities.assign',
      'tasks.view',
      'tasks.create',
      'tasks.update',
      'tasks.assign',
      'schedule.view',
      'field_reports.view',
      'field_reports.submit',
      'field_reports.verify',
      'performance.view',
    ],
  },
  {
    key: 'FIELD_AGENT',
    name: 'Field Agent',
    description:
      'Executes assigned campaign work and submits field reports.',
    permissions: [
      'campaign.view',
      'activities.view',
      'tasks.view',
      'schedule.view',
      'field_reports.submit',
    ],
  },
] as const;

export type SystemRoleKey =
  (typeof SYSTEM_ROLES)[number]['key'];
