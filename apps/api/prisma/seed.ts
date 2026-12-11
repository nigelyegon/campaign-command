
// import { PrismaClient } from '@prisma/client';

// const prisma = new PrismaClient();

// /**
//  * Shared permission catalogue.
//  *
//  * Permissions are global definitions. Their grants are campaign-specific
//  * through CampaignRolePermission.
//  *
//  * Finance approval is deliberately excluded from every default role.
//  */
// const PERMISSIONS = [
//   // Campaign
//   ['campaign.view', 'campaign', 'view', 'View campaign workspace'],
//   ['campaign.update', 'campaign', 'update', 'Update campaign details'],

//   // Personnel
//   ['personnel.view', 'personnel', 'view', 'View campaign personnel'],
//   ['personnel.create', 'personnel', 'create', 'Create personnel'],
//   ['personnel.update', 'personnel', 'update', 'Update personnel'],
//   ['personnel.deactivate', 'personnel', 'deactivate', 'Deactivate personnel'],
//   ['personnel.delete', 'personnel', 'delete', 'Soft-delete personnel'],
//   ['personnel.restore', 'personnel', 'restore', 'Restore deleted personnel'],

//   // Teams
//   ['teams.view', 'teams', 'view', 'View campaign teams'],
//   ['teams.create', 'teams', 'create', 'Create teams'],
//   ['teams.update', 'teams', 'update', 'Update teams'],
//   ['teams.delete', 'teams', 'delete', 'Soft-delete teams'],

//   // Activities
//   ['activities.view', 'activities', 'view', 'View activities'],
//   ['activities.create', 'activities', 'create', 'Create activities'],
//   ['activities.update', 'activities', 'update', 'Update activities'],
//   ['activities.delete', 'activities', 'delete', 'Soft-delete activities'],
//   ['activities.assign', 'activities', 'assign', 'Assign activities'],
//   ['activities.restore', 'activities', 'restore', 'Restore deleted activities'],


//   // Tasks
//   ['tasks.view', 'tasks', 'view', 'View tasks'],
//   ['tasks.create', 'tasks', 'create', 'Create tasks'],
//   ['tasks.update', 'tasks', 'update', 'Update tasks'],
//   ['tasks.delete', 'tasks', 'delete', 'Soft-delete tasks'],
//   ['tasks.assign', 'tasks', 'assign', 'Assign tasks'],

//   // Schedule
//   ['schedule.view', 'schedule', 'view', 'View campaign schedule'],

//   // Field reports
//   ['field_reports.view', 'field_reports', 'view', 'View field reports'],
//   ['field_reports.submit', 'field_reports', 'submit', 'Submit field reports'],
//   ['field_reports.verify', 'field_reports', 'verify', 'Verify field reports'],

//   // Performance
//   ['performance.view', 'performance', 'view', 'View campaign performance'],

//   // Finance
//   ['finance.view', 'finance', 'view', 'View campaign finance'],
//   ['finance.create', 'finance', 'create', 'Create finance records'],
//   ['finance.update', 'finance', 'update', 'Update finance records'],
//   ['finance.submit', 'finance', 'submit', 'Submit finance records'],
//   [
//     'finance.approve',
//     'finance',
//     'approve',
//     'Approve finance records',
//   ],

//   // Reporting
//   ['reporting.view', 'reporting', 'view', 'View campaign reports'],
//   ['reporting.export', 'reporting', 'export', 'Export campaign reports'],

//   // Access management
//   ['access.roles.view', 'access', 'view_roles', 'View campaign roles'],
//   ['access.roles.manage', 'access', 'manage_roles', 'Create and manage campaign roles'],
//   ['access.roles.assign', 'access', 'assign_roles', 'Assign campaign roles'],
//   [
//     'access.managers.appoint',
//     'access',
//     'appoint_managers',
//     'Appoint campaign managers',
//   ],
//   [
//     'access.managers.revoke',
//     'access',
//     'revoke_managers',
//     'Revoke campaign managers',
//   ],
//   [
//     'access.deputies.manage',
//     'access',
//     'manage_deputies',
//     'Appoint and revoke deputy campaign managers',
//   ],
//   [
//     'access.memberships.view',
//     'access',
//     'view_memberships',
//     'View campaign memberships',
//   ],
// ] as const;

// /**
//  * System role definitions.
//  *
//  * No default role receives finance.approve.
//  */
// const SYSTEM_ROLES = [
//   {
//     key: 'CAMPAIGN_MANAGER',
//     name: 'Campaign Manager',
//     description: 'Full campaign operational and access management.',
//     permissions: [
//       'campaign.view',
//       'campaign.update',


//       'teams.view',
//       'teams.create',
//       'teams.update',
//       'teams.delete',

//       // Personnel
//       'personnel.view',
//       'personnel.create',
//       'personnel.update',
//       'personnel.deactivate',
//       'personnel.delete',
//       'personnel.restore',

//       // Activities
//       'activities.view',
//       'activities.create',
//       'activities.update',
//       'activities.delete',
//       'activities.assign',
//       'activities.restore',

//       'tasks.view',
//       'tasks.create',
//       'tasks.update',
//       'tasks.delete',
//       'tasks.assign',

//       'schedule.view',

//       'field_reports.view',
//       'field_reports.verify',

//       'performance.view',

//       'finance.view',
//       'finance.create',
//       'finance.update',
//       'finance.submit',

//       'reporting.view',
//       'reporting.export',

//       'access.roles.view',
//       'access.roles.manage',
//       'access.roles.assign',
//       'access.managers.appoint',
//       'access.managers.revoke',
//       'access.deputies.manage',
//       'access.memberships.view',
//     ],
//   },
//   {
//     key: 'DEPUTY_CAMPAIGN_MANAGER',
//     name: 'Deputy Campaign Manager',
//     description:
//       'Delegated operational management without authority to appoint or revoke campaign managers.',
//     permissions: [
//       'campaign.view',

//       // Personnel
//       'personnel.view',
//       'personnel.create',
//       'personnel.update',
//       'personnel.deactivate',
//       'personnel.delete',
//       'personnel.restore',

//       'teams.view',
//       'teams.create',
//       'teams.update',
//       'teams.delete',

//       // Activities
//       'activities.view',
//       'activities.create',
//       'activities.update',
//       'activities.delete',
//       'activities.assign',
//       'activities.restore',

//       'tasks.view',
//       'tasks.create',
//       'tasks.update',
//       'tasks.delete',
//       'tasks.assign',

//       'schedule.view',

//       'field_reports.view',
//       'field_reports.verify',

//       'performance.view',

//       'finance.view',
//       'finance.create',
//       'finance.update',
//       'finance.submit',

//       'reporting.view',
//       'reporting.export',

//       'access.memberships.view',
//     ],
//   },
//   {
//     key: 'FIELD_COORDINATOR',
//     name: 'Field Coordinator',
//     description:
//       'Coordinates assigned field teams, activities, tasks and field reporting.',
//     permissions: [
//       'campaign.view',
//       'personnel.view',
//       'teams.view',
//       'activities.view',
//       'activities.create',
//       'activities.update',
//       'activities.assign',
//       'tasks.view',
//       'tasks.create',
//       'tasks.update',
//       'tasks.assign',
//       'schedule.view',
//       'field_reports.view',
//       'field_reports.submit',
//       'field_reports.verify',
//       'performance.view',
//     ],
//   },
//   {
//     key: 'FIELD_AGENT',
//     name: 'Field Agent',
//     description:
//       'Executes assigned campaign work and submits field reports.',
//     permissions: [
//       'campaign.view',
//       'activities.view',
//       'tasks.view',
//       'schedule.view',
//       'field_reports.submit',
//     ],
//   },
// ] as const;

// async function main() {
//   console.log('Starting campaign RBAC seed...');

//   await prisma.$transaction(
//     async (tx) => {
//       // 1. Create or update shared permission definitions.
//       const permissionIds = new Map<string, string>();

//       for (const [code, module, action, description] of PERMISSIONS) {
//         const permission = await tx.campaignPermission.upsert({
//           where: { code },
//           update: {
//             module,
//             action,
//             description,
//             isSensitive:
//               code === 'finance.approve' ||
//               code.startsWith('access.managers.') ||
//               code.startsWith('access.roles.'),
//           },
//           create: {
//             code,
//             module,
//             action,
//             description,
//             isSensitive:
//               code === 'finance.approve' ||
//               code.startsWith('access.managers.') ||
//               code.startsWith('access.roles.'),
//           },
//         });

//         permissionIds.set(code, permission.id);
//       }

//       console.log(`Permissions processed: ${permissionIds.size}`);

//       // 2. Load campaigns.
//       const campaigns = await tx.campaign.findMany({
//         select: {
//           id: true,
//           name: true,
//         },
//       });

//       console.log(`Campaigns found: ${campaigns.length}`);

//       // 3. Create campaign-specific system roles and their permissions.
//       const roleIdsByCampaign = new Map<
//         string,
//         Map<string, string>
//       >();

//       for (const campaign of campaigns) {
//         const campaignRoleIds = new Map<string, string>();

//         for (const definition of SYSTEM_ROLES) {
//           const role = await tx.campaignRole.upsert({
//             where: {
//               campaignId_key: {
//                 campaignId: campaign.id,
//                 key: definition.key,
//               },
//             },
//             update: {
//               name: definition.name,
//               description: definition.description,
//               isSystem: true,
//               isActive: true,
//             },
//             create: {
//               campaignId: campaign.id,
//               key: definition.key,
//               name: definition.name,
//               description: definition.description,
//               isSystem: true,
//               isActive: true,
//             },
//           });

//           campaignRoleIds.set(definition.key, role.id);

//           const grants = definition.permissions.map((code) => {
//             const permissionId = permissionIds.get(code);

//             if (!permissionId) {
//               throw new Error(
//                 `Permission "${code}" is not in the permission catalogue.`,
//               );
//             }

//             return {
//               roleId: role.id,
//               permissionId,
//             };
//           });

//           await tx.campaignRolePermission.createMany({
//             data: grants,
//             skipDuplicates: true,
//           });
//         }

//         roleIdsByCampaign.set(campaign.id, campaignRoleIds);

//         console.log(`System roles processed: ${campaign.name}`);
//       }

//       // 4. Assign Campaign Manager to active legacy ADMIN memberships.
//       //    The legacy Membership.role field remains unchanged.
//       const legacyAdmins = await tx.membership.findMany({
//         where: {
//           role: 'ADMIN',
//           status: 'ACTIVE',
//         },
//         select: {
//           id: true,
//           campaignId: true,
//           userId: true,
//           role: true,
//           campaign: {
//             select: {
//               name: true,
//             },
//           },
//         },
//       });

//       let newAssignments = 0;

//       for (const membership of legacyAdmins) {
//         const roleId = roleIdsByCampaign
//           .get(membership.campaignId)
//           ?.get('CAMPAIGN_MANAGER');

//         if (!roleId) {
//           throw new Error(
//             `Campaign Manager role missing for campaign ${membership.campaignId}`,
//           );
//         }

//         const existingAssignment = await tx.membershipRole.findUnique({
//           where: {
//             membershipId_roleId: {
//               membershipId: membership.id,
//               roleId,
//             },
//           },
//         });

//         if (existingAssignment) {
//           continue;
//         }

//         await tx.membershipRole.create({
//           data: {
//             campaignId: membership.campaignId,
//             membershipId: membership.id,
//             roleId,
//           },
//         });

//         // Bootstrap action: actor fields remain null because this is a
//         // system migration, not an action performed by the assigned user.
//         await tx.campaignAuditEvent.create({
//           data: {
//             campaignId: membership.campaignId,
//             action: 'RBAC_ROLE_ASSIGNED',
//             entityType: 'MembershipRole',
//             entityId: membership.id,
//             after: {
//               roleKey: 'CAMPAIGN_MANAGER',
//               roleId,
//               membershipId: membership.id,
//               legacyRole: membership.role,
//             },
//             metadata: {
//               source: 'rbac-seed',
//               reason: 'legacy-admin-bootstrap',
//             },
//           },
//         });

//         newAssignments++;

//         console.log(
//           `Campaign Manager assigned: ${membership.campaign.name}`,
//         );
//       }

//       console.log(`New manager assignments: ${newAssignments}`);
//     },
//     {
//       maxWait: 10000,
//       timeout: 60000,
//     },
//   );

//   console.log('Campaign RBAC seed completed successfully.');
// }

// main()
//   .catch((error) => {
//     console.error('Campaign RBAC seed failed:', error);
//     process.exitCode = 1;
//   })
//   .finally(async () => {
//     await prisma.$disconnect();
//   });



import { PrismaClient } from '@prisma/client';

import {
  assignCampaignManager,
  ensurePermissionCatalogue,
  provisionCampaignRoles,
} from '../src/campaign-access/campaign-rbac-provisioner';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting campaign RBAC seed...');

  await prisma.$transaction(
    async (tx) => {
      // 1. Ensure all shared permission definitions exist.
      const permissionIds = await ensurePermissionCatalogue(tx);

      console.log(`Permissions processed: ${permissionIds.size}`);

      // 2. Load existing campaigns.
      const campaigns = await tx.campaign.findMany({
        select: {
          id: true,
          name: true,
        },
      });

      console.log(`Campaigns found: ${campaigns.length}`);

      // 3. Provision system roles and grants for every campaign.
      const roleIdsByCampaign = new Map<
        string,
        Map<string, string>
      >();

      for (const campaign of campaigns) {
        const roleIds = await provisionCampaignRoles(
          tx,
          campaign.id,
          permissionIds,
        );

        roleIdsByCampaign.set(campaign.id, roleIds);

        console.log(`System roles processed: ${campaign.name}`);
      }

      // 4. Bootstrap active legacy ADMIN memberships.
      //    Membership.role remains unchanged.
      const legacyAdmins = await tx.membership.findMany({
        where: {
          role: 'ADMIN',
          status: 'ACTIVE',
        },
        select: {
          id: true,
          campaignId: true,
          role: true,
          campaign: {
            select: {
              name: true,
            },
          },
        },
      });

      let newAssignments = 0;

      for (const membership of legacyAdmins) {
        const roleId = roleIdsByCampaign
          .get(membership.campaignId)
          ?.get('CAMPAIGN_MANAGER');

        if (!roleId) {
          throw new Error(
            `Campaign Manager role missing for campaign ${membership.campaignId}`,
          );
        }

        const assigned = await assignCampaignManager(
          tx,
          membership.campaignId,
          membership.id,
          roleId,
          {
            source: 'rbac-seed',
            reason: 'legacy-admin-bootstrap',
            legacyRole: membership.role,
          },
        );

        if (assigned) {
          newAssignments++;

          console.log(
            `Campaign Manager assigned: ${membership.campaign.name}`,
          );
        }
      }

      console.log(`New manager assignments: ${newAssignments}`);
    },
    {
      maxWait: 10000,
      timeout: 60000,
    },
  );

  console.log('Campaign RBAC seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Campaign RBAC seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
