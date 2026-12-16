import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { SetCampaignRolesDto } from '../dto/set-campaign-roles.dto';

export interface CampaignMemberListQuery {
  search?: string;
  roleKey?: string;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class CampaignRolesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Campaign roles are provisioned by campaign-rbac-provisioner; this is
   * a read-only view of them plus their permission codes grouped by module.
   */
  async listRoles(campaignId: string) {
    const roles = await this.prisma.campaignRole.findMany({
      where: { campaignId },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        isSystem: true,
        isActive: true,
        permissions: {
          select: {
            permission: {
              select: {
                code: true,
                module: true,
                action: true,
                description: true,
                isSensitive: true,
              },
            },
          },
        },
      },
    });

    return roles.map((r) => {
      const grouped: Record<string, string[]> = {};
      for (const { permission } of r.permissions) {
        (grouped[permission.module] ??= []).push(permission.code);
      }
      return {
        id: r.id,
        key: r.key,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        isActive: r.isActive,
        permissionsByModule: grouped,
        permissionCount: r.permissions.length,
      };
    });
  }

  async listMembers(campaignId: string, query: CampaignMemberListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    const where = {
      campaignId,
      ...(query.search
        ? {
            user: {
              OR: [
                {
                  email: {
                    contains: query.search,
                    mode: 'insensitive' as const,
                  },
                },
                {
                  name: {
                    contains: query.search,
                    mode: 'insensitive' as const,
                  },
                },
              ],
            },
          }
        : {}),
      ...(query.roleKey
        ? {
            roleAssignments: {
              some: { role: { key: query.roleKey, campaignId } },
            },
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.membership.count({ where }),
      this.prisma.membership.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              platformRole: true,
              isActive: true,
            },
          },
          roleAssignments: {
            select: {
              role: {
                select: { id: true, key: true, name: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: rows.map((m) => ({
        membershipId: m.id,
        status: m.status,
        joinedAt: m.createdAt,
        user: m.user,
        roles: m.roleAssignments.map((ra) => ra.role),
      })),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Replace the user's campaign role set. Transactional, audited.
   * The user must already have an ACTIVE membership in the campaign.
   */
  async setUserRoles(
    campaignId: string,
    targetUserId: string,
    dto: SetCampaignRolesDto,
    actorUserId: string,
  ) {
    const membership = await this.prisma.membership.findUnique({
      where: { campaignId_userId: { campaignId, userId: targetUserId } },
      select: {
        id: true,
        status: true,
        roleAssignments: {
          select: { roleId: true, role: { select: { key: true } } },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException(
        'User has no membership in this campaign.',
      );
    }

    if (membership.status !== 'ACTIVE') {
      throw new BadRequestException(
        'Cannot assign roles to a non-active membership.',
      );
    }

    const requestedIds = [...new Set(dto.roleIds)];
    if (requestedIds.length > 0) {
      const roles = await this.prisma.campaignRole.findMany({
        where: { campaignId, id: { in: requestedIds }, isActive: true },
        select: { id: true },
      });
      if (roles.length !== requestedIds.length) {
        throw new BadRequestException(
          'One or more roles are invalid or inactive for this campaign.',
        );
      }
    }

    const beforeRoleKeys = membership.roleAssignments.map(
      (ra) => ra.role.key,
    );

    return this.prisma.$transaction(async (tx) => {
      await tx.membershipRole.deleteMany({
        where: { membershipId: membership.id, campaignId },
      });

      if (requestedIds.length > 0) {
        await tx.membershipRole.createMany({
          data: requestedIds.map((roleId) => ({
            campaignId,
            membershipId: membership.id,
            roleId,
          })),
        });
      }

      const after = await tx.membershipRole.findMany({
        where: { membershipId: membership.id, campaignId },
        select: { role: { select: { key: true } } },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId,
          actorMembershipId: null,
          action: 'RBAC_ROLES_UPDATED',
          entityType: 'MembershipRole',
          entityId: membership.id,
          before: { roleKeys: beforeRoleKeys },
          after: { roleKeys: after.map((ra) => ra.role.key) },
          metadata: { targetUserId },
        },
      });

      return {
        userId: targetUserId,
        membershipId: membership.id,
        roles: after.map((ra) => ra.role.key),
      };
    });
  }
}