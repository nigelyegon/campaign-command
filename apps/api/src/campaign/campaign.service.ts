import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';

import {
  assignCampaignManager,
  ensurePermissionCatalogue,
  provisionCampaignRoles,
} from '../campaign-access/campaign-rbac-provisioner';

@Injectable()
export class CampaignService {
  constructor(
    private readonly prisma: PrismaService,
  ) { }

  // ─── Soft delete ────────────────────────────────────────────────

  async softDelete(id: string, userId: string, reason?: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, deletedAt: null },
    });
    if (!campaign) throw new NotFoundException('Campaign not found.');

    const orgMember = await this.prisma.organizationMembership.findFirst({
      where: { organizationId: campaign.organizationId, userId },
    });
    if (!orgMember || !['OWNER', 'ADMIN'].includes(orgMember.role)) {
      throw new ForbiddenException('Only organization owners or admins can delete campaigns.');
    }

    return this.prisma.campaign.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: userId,
        deletionReason: reason?.trim() || null,
      },
    });
  }

  // ─── Restore ────────────────────────────────────────────────────

  async restore(id: string, userId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, deletedAt: { not: null } },
    });
    if (!campaign) throw new NotFoundException('Deleted campaign not found.');

    const orgMember = await this.prisma.organizationMembership.findFirst({
      where: { organizationId: campaign.organizationId, userId },
    });
    if (!orgMember || !['OWNER', 'ADMIN'].includes(orgMember.role)) {
      throw new ForbiddenException('Only organization owners or admins can restore campaigns.');
    }

    return this.prisma.campaign.update({
      where: { id },
      data: { deletedAt: null, deletedById: null, deletionReason: null },
    });
  }

  // ─── Update (edit campaign) ─────────────────────────────────────

  async update(
    userId: string,
    campaignId: string,
    dto: UpdateCampaignDto,
  ) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, deletedAt: null },
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found.');
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        campaignId_userId: {
          campaignId,
          userId,
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'You do not have access to this campaign.',
      );
    }

    return this.prisma.campaign.update({
      where: { id: campaignId },
      data: {
        name: dto.name?.trim(),
        positionType: dto.positionType,
        status: dto.status,
        electionYear:
          dto.electionYear === undefined ? undefined : dto.electionYear,
        constituencyId:
          dto.constituencyId === undefined
            ? undefined
            : dto.constituencyId?.trim() || null,
      },
      include: {
        organization: { select: { id: true, name: true } },
        constituency: true,
        wards: {
          include: {
            ward: {
              select: { id: true, name: true, code: true, constituencyId: true },
            },
          },
        },
      },
    });
  }

  // ─── Create ─────────────────────────────────────────────────────

  async create(userId: string, dto: CreateCampaignDto) {
    const constituencyId = dto.constituencyId?.trim() || null;

    // Prefer wardIds, while retaining legacy wardId compatibility.
    const wardIds = [
      ...new Set(
        (
          dto.wardIds?.length
            ? dto.wardIds
            : dto.wardId
              ? [dto.wardId]
              : []
        ).filter(Boolean),
      ),
    ];

    return this.prisma.$transaction(async (tx) => {
      // 1. Verify active organization membership.
      const organizationMembership =
        await tx.organizationMembership.findUnique({
          where: {
            organizationId_userId: {
              organizationId: dto.organizationId,
              userId,
            },
          },
          include: {
            organization: {
              select: { id: true, name: true, status: true },
            },
          },
        });

      if (
        !organizationMembership ||
        organizationMembership.status !== 'ACTIVE'
      ) {
        throw new ForbiddenException(
          'You do not have active membership in this organization.',
        );
      }

      if (organizationMembership.organization.status !== 'ACTIVE') {
        throw new ForbiddenException('This organization is not active.');
      }

      // 2. Only organization owners and admins can create campaigns.
      if (!['OWNER', 'ADMIN'].includes(organizationMembership.role)) {
        throw new ForbiddenException(
          'Only organization owners and administrators can create campaigns.',
        );
      }

      // 3. Verify constituency if supplied.
      if (constituencyId) {
        const constituency = await tx.constituency.findUnique({
          where: { id: constituencyId },
          select: { id: true },
        });
        if (!constituency) {
          throw new BadRequestException(
            'The selected constituency does not exist.',
          );
        }
      }

      // 4. Validate selected wards.
      if (wardIds.length > 0) {
        const existingWards = await tx.ward.findMany({
          where: { id: { in: wardIds } },
          select: { id: true, constituencyId: true },
        });

        const existingIds = new Set(existingWards.map((ward) => ward.id));
        const missingIds = wardIds.filter((id) => !existingIds.has(id));

        if (missingIds.length > 0) {
          throw new BadRequestException(
            `The following ward IDs do not exist: ${missingIds.join(', ')}`,
          );
        }

        if (
          constituencyId &&
          existingWards.some(
            (ward) => ward.constituencyId !== constituencyId,
          )
        ) {
          throw new BadRequestException(
            'Every selected ward must belong to the selected constituency.',
          );
        }
      }

      // 5. Create campaign under the explicitly selected organization.
      const campaign = await tx.campaign.create({
        data: {
          organizationId: dto.organizationId,
          name: dto.name.trim(),
          positionType: dto.positionType,
          electionYear: dto.electionYear,
          constituencyId,
          status: 'ACTIVE',
          wards: {
            create: wardIds.map((wardId) => ({
              ward: { connect: { id: wardId } },
            })),
          },
        },
      });

      // 6. Create the creator's active campaign membership.
      const membership = await tx.membership.create({
        data: {
          campaignId: campaign.id,
          userId,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      });

      // 7. Ensure the shared permission catalogue exists.
      const permissionIds = await ensurePermissionCatalogue(tx);

      // 8. Provision the four campaign system roles.
      const roleIds = await provisionCampaignRoles(
        tx,
        campaign.id,
        permissionIds,
      );

      const managerRoleId = roleIds.get('CAMPAIGN_MANAGER');

      if (!managerRoleId) {
        throw new Error('Campaign Manager role was not provisioned.');
      }

      // 9. Assign Campaign Manager to the creator.
      await assignCampaignManager(
        tx,
        campaign.id,
        membership.id,
        managerRoleId,
        {
          actorUserId: userId,
          actorMembershipId: membership.id,
          source: 'campaign-creation',
          reason: 'campaign-creator-bootstrap',
          legacyRole: 'ADMIN',
        },
      );

      // 10. Record campaign creation.
      await tx.campaignAuditEvent.create({
        data: {
          campaignId: campaign.id,
          actorUserId: userId,
          actorMembershipId: membership.id,
          action: 'CAMPAIGN_CREATED',
          entityType: 'Campaign',
          entityId: campaign.id,
          after: {
            organizationId: dto.organizationId,
            name: campaign.name,
            positionType: campaign.positionType,
            electionYear: campaign.electionYear,
            constituencyId: campaign.constituencyId,
            wardIds,
          },
          metadata: {
            source: 'campaign-api',
            organizationMembershipId: organizationMembership.id,
            organizationRole: organizationMembership.role,
          },
        },
      });

      // 11. Return the fully provisioned campaign.
      return tx.campaign.findUniqueOrThrow({
        where: { id: campaign.id },
        include: {
          organization: { select: { id: true, name: true } },
          wards: {
            include: {
              ward: {
                include: {
                  constituency: { include: { county: true } },
                },
              },
            },
          },
          _count: { select: { personnel: true, activities: true } },
        },
      });
    });
  }

  // ─── List ───────────────────────────────────────────────────────

  async findAllForUser(userId: string, includeDeleted = false) {
    return this.prisma.campaign.findMany({
      where: {
        ...(includeDeleted
          ? { deletedAt: { not: null } }
          : { deletedAt: null }),
        memberships: {
          some: {
            userId,
            status: 'ACTIVE',
          },
        },
      },
      include: {
        organization: { select: { id: true, name: true } },
        wards: {
          include: {
            ward: {
              select: {
                id: true,
                name: true,
                code: true,
                constituencyId: true,
              },
            },
          },
        },
        _count: { select: { personnel: true, activities: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Get one ────────────────────────────────────────────────────

  async findOne(userId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: {
        id: campaignId,
        deletedAt: null,
      },
      include: {
        organization: true,
        constituency: true,
        wards: {
          include: {
            ward: {
              include: {
                constituency: { include: { county: true } },
              },
            },
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found.');
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        campaignId_userId: {
          campaignId,
          userId,
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'You do not have access to this campaign.',
      );
    }

    return campaign;
  }
}
