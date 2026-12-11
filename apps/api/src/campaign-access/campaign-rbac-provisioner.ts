
import { Prisma } from '@prisma/client';

import {
  PERMISSIONS,
  SYSTEM_ROLES,
  SystemRoleKey,
} from './system-role-definitions';

export type CampaignRoleIds = Map<SystemRoleKey, string>;

export interface CampaignManagerAssignmentOptions {
  actorUserId?: string | null;
  actorMembershipId?: string | null;
  source: string;
  reason: string;
  legacyRole?: string | null;
}

/**
 * Create or update the shared permission definitions.
 *
 * Safe to call repeatedly. Existing permission IDs are preserved.
 */
export async function ensurePermissionCatalogue(
  tx: Prisma.TransactionClient,
): Promise<Map<string, string>> {
  const permissionIds = new Map<string, string>();

  for (const [code, module, action, description] of PERMISSIONS) {
    const isSensitive =
      code === 'finance.approve' ||
      code.startsWith('access.managers.') ||
      code.startsWith('access.roles.');

    const permission = await tx.campaignPermission.upsert({
      where: { code },
      update: {
        module,
        action,
        description,
        isSensitive,
      },
      create: {
        code,
        module,
        action,
        description,
        isSensitive,
      },
    });

    permissionIds.set(code, permission.id);
  }

  return permissionIds;
}

/**
 * Provision the four system roles and their permission grants
 * for one campaign.
 *
 * Existing roles and grants are preserved. Missing grants are added.
 */
export async function provisionCampaignRoles(
  tx: Prisma.TransactionClient,
  campaignId: string,
  permissionIds: Map<string, string>,
): Promise<CampaignRoleIds> {
  const roleIds = new Map<SystemRoleKey, string>();

  for (const definition of SYSTEM_ROLES) {
    const role = await tx.campaignRole.upsert({
      where: {
        campaignId_key: {
          campaignId,
          key: definition.key,
        },
      },
      update: {
        name: definition.name,
        description: definition.description,
        isSystem: true,
        isActive: true,
      },
      create: {
        campaignId,
        key: definition.key,
        name: definition.name,
        description: definition.description,
        isSystem: true,
        isActive: true,
      },
    });

    roleIds.set(definition.key, role.id);

    const grants = definition.permissions.map((code) => {
      const permissionId = permissionIds.get(code);

      if (!permissionId) {
        throw new Error(
          `Permission "${code}" is missing from the shared permission catalogue.`,
        );
      }

      return {
        roleId: role.id,
        permissionId,
      };
    });

    await tx.campaignRolePermission.createMany({
      data: grants,
      skipDuplicates: true,
    });
  }

  return roleIds;
}

/**
 * Assign Campaign Manager to a membership.
 *
 * Idempotent: an existing assignment is not duplicated and does not
 * generate a second assignment audit event.
 */
export async function assignCampaignManager(
  tx: Prisma.TransactionClient,
  campaignId: string,
  membershipId: string,
  roleId: string,
  options: CampaignManagerAssignmentOptions,
): Promise<boolean> {
  const existing = await tx.membershipRole.findUnique({
    where: {
      membershipId_roleId: {
        membershipId,
        roleId,
      },
    },
  });

  if (existing) {
    return false;
  }

  await tx.membershipRole.create({
    data: {
      campaignId,
      membershipId,
      roleId,
    },
  });

  await tx.campaignAuditEvent.create({
    data: {
      campaignId,
      actorUserId: options.actorUserId ?? null,
      actorMembershipId: options.actorMembershipId ?? null,
      action: 'RBAC_ROLE_ASSIGNED',
      entityType: 'MembershipRole',
      entityId: membershipId,
      after: {
        roleKey: 'CAMPAIGN_MANAGER',
        roleId,
        membershipId,
        legacyRole: options.legacyRole ?? null,
      },
      metadata: {
        source: options.source,
        reason: options.reason,
      },
    },
  });

  return true;
}
