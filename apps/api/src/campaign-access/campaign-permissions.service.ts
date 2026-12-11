import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CampaignPermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getEffectivePermissions(
    userId: string,
    campaignId: string,
  ): Promise<Set<string>> {
    const membership = await this.prisma.membership.findUnique({
      where: {
        campaignId_userId: {
          campaignId,
          userId,
        },
      },
      select: {
        id: true,
        status: true,
        roleAssignments: {
          where: {
            campaignId,
            role: {
              isActive: true,
            },
          },
          select: {
            role: {
              select: {
                permissions: {
                  select: {
                    permission: {
                      select: {
                        code: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'You do not have an active membership in this campaign',
      );
    }

    const permissions = new Set<string>();

    for (const assignment of membership.roleAssignments) {
      for (const grant of assignment.role.permissions) {
        permissions.add(grant.permission.code);
      }
    }

    return permissions;
  }

  async hasPermission(
    userId: string,
    campaignId: string,
    permission: string,
  ): Promise<boolean> {
    const permissions = await this.getEffectivePermissions(
      userId,
      campaignId,
    );

    return permissions.has(permission);
  }

  async assertHasPermission(
    userId: string,
    campaignId: string,
    permission: string,
  ): Promise<void> {
    const permissions = await this.getEffectivePermissions(
      userId,
      campaignId,
    );

    if (!permissions.has(permission)) {
      throw new ForbiddenException(
        `Missing required campaign permission: ${permission}`,
      );
    }
  }

  async assertHasAllPermissions(
    userId: string,
    campaignId: string,
    requiredPermissions: string[],
  ): Promise<void> {
    const permissions = await this.getEffectivePermissions(
      userId,
      campaignId,
    );

    const missing = requiredPermissions.filter(
      (permission) => !permissions.has(permission),
    );

    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required campaign permissions: ${missing.join(', ')}`,
      );
    }
  }
}