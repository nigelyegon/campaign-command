import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { CampaignPermissionsService } from '../campaign-access/campaign-permissions.service';

import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { TeamQueryDto } from './dto/team-query.dto';

const TEAM_INCLUDE = {
  memberships: {
    where: {
      leftAt: null,
    },
    orderBy: {
      joinedAt: 'asc',
    },
    include: {
      personnel: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          status: true,
          wardId: true,
        },
      },
    },
  },
  _count: {
    select: {
      memberships: {
        where: {
          leftAt: null,
        },
      },
    },
  },
} satisfies Prisma.TeamInclude;

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CampaignPermissionsService,
  ) {}

  private async assertCampaignPermission(
    userId: string,
    campaignId: string,
    permission: string,
  ): Promise<void> {
    await this.permissions.assertHasPermission(
      userId,
      campaignId,
      permission,
    );
  }

  private normalizeName(name: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');

    if (normalized.length < 2 || normalized.length > 100) {
      throw new BadRequestException(
        'Team name must contain between 2 and 100 characters.',
      );
    }

    return normalized;
  }

  private normalizeDescription(
    description?: string | null,
  ): string | null | undefined {
    if (description === undefined) {
      return undefined;
    }

    if (description === null || description.trim() === '') {
      return null;
    }

    const normalized = description.trim();

    if (normalized.length > 500) {
      throw new BadRequestException(
        'Team description cannot exceed 500 characters.',
      );
    }

    return normalized;
  }

  private async assertTeamExists(
    tx: Prisma.TransactionClient,
    campaignId: string,
    teamId: string,
    includeDeleted = false,
  ) {
    const team = await tx.team.findFirst({
      where: {
        id: teamId,
        campaignId,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
    });

    if (!team) {
      throw new NotFoundException(
        'Team not found in this campaign.',
      );
    }

    return team;
  }

  private handleDatabaseError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A team with this name already exists, or this person is already an active member of the team.',
      );
    }

    throw error;
  }

  async create(
    userId: string,
    campaignId: string,
    dto: CreateTeamDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.create',
    );

    const name = this.normalizeName(dto.name);
    const description = this.normalizeDescription(dto.description);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const campaign = await tx.campaign.findUnique({
          where: { id: campaignId },
          select: { id: true },
        });

        if (!campaign) {
          throw new NotFoundException('Campaign not found.');
        }

        const team = await tx.team.create({
          data: {
            campaignId,
            name,
            ...(description !== undefined ? { description } : {}),
          },
          include: TEAM_INCLUDE,
        });

        await tx.campaignAuditEvent.create({
          data: {
            campaignId,
            actorUserId: userId,
            action: 'TEAM_CREATED',
            entityType: 'Team',
            entityId: team.id,
            after: {
              name: team.name,
              description: team.description,
              status: team.status,
            },
          },
        });

        return team;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async findAll(
    userId: string,
    campaignId: string,
    query: TeamQueryDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.view',
    );

    const page = query.page || 1;
    const limit = query.limit || 25;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.TeamWhereInput = {
      campaignId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              {
                name: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                description: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.team.findMany({
        where,
        include: TEAM_INCLUDE,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        skip,
        take: limit,
      }),
      this.prisma.team.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(
    userId: string,
    campaignId: string,
    teamId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.view',
    );

    const team = await this.prisma.team.findFirst({
      where: {
        id: teamId,
        campaignId,
        deletedAt: null,
      },
      include: TEAM_INCLUDE,
    });

    if (!team) {
      throw new NotFoundException(
        'Team not found in this campaign.',
      );
    }

    return team;
  }

  async update(
    userId: string,
    campaignId: string,
    teamId: string,
    dto: UpdateTeamDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.update',
    );

    if (
      dto.name === undefined &&
      dto.description === undefined &&
      dto.status === undefined
    ) {
      throw new BadRequestException(
        'Provide at least one field to update.',
      );
    }

    const data: Prisma.TeamUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = this.normalizeName(dto.name);
    }

    if (dto.description !== undefined) {
      data.description = this.normalizeDescription(dto.description);
    }

    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const team = await this.assertTeamExists(
          tx,
          campaignId,
          teamId,
        );

        const updated = await tx.team.update({
          where: { id: teamId },
          data,
          include: TEAM_INCLUDE,
        });

        await tx.campaignAuditEvent.create({
          data: {
            campaignId,
            actorUserId: userId,
            action: 'TEAM_UPDATED',
            entityType: 'Team',
            entityId: teamId,
            before: {
              name: team.name,
              description: team.description,
              status: team.status,
            },
            after: {
              name: updated.name,
              description: updated.description,
              status: updated.status,
            },
          },
        });

        return updated;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async addMember(
    userId: string,
    campaignId: string,
    teamId: string,
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.update',
    );

    try {
      return await this.prisma.$transaction(async (tx) => {
        const team = await this.assertTeamExists(
          tx,
          campaignId,
          teamId,
        );

        if (team.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Members cannot be added to an inactive team.',
          );
        }

        const person = await tx.personnel.findFirst({
          where: {
            id: personnelId,
            campaignId,
            deletedAt: null,
          },
          select: {
            id: true,
            fullName: true,
            status: true,
          },
        });

        if (!person) {
          throw new NotFoundException(
            'Personnel record not found in this campaign.',
          );
        }

        if (person.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Inactive personnel cannot be added to a team.',
          );
        }

        const existingMembership = await tx.teamMembership.findFirst({
          where: {
            teamId,
            personnelId,
            leftAt: null,
          },
        });

        if (existingMembership) {
          throw new ConflictException(
            'This person is already an active member of the team.',
          );
        }

        const membership = await tx.teamMembership.create({
          data: {
            teamId,
            personnelId,
          },
          include: {
            personnel: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                status: true,
              },
            },
          },
        });

        await tx.campaignAuditEvent.create({
          data: {
            campaignId,
            actorUserId: userId,
            action: 'TEAM_MEMBER_ADDED',
            entityType: 'TeamMembership',
            entityId: membership.id,
            after: {
              teamId,
              teamName: team.name,
              personnelId,
              personnelName: person.fullName,
              joinedAt: membership.joinedAt.toISOString(),
            },
          },
        });

        return membership;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async removeMember(
    userId: string,
    campaignId: string,
    teamId: string,
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.update',
    );

    return this.prisma.$transaction(async (tx) => {
      const team = await this.assertTeamExists(
        tx,
        campaignId,
        teamId,
      );

      const membership = await tx.teamMembership.findFirst({
        where: {
          teamId,
          personnelId,
          leftAt: null,
        },
        include: {
          personnel: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      if (!membership) {
        throw new NotFoundException(
          'Active team membership not found.',
        );
      }

      const leftAt = new Date();

      await tx.teamMembership.update({
        where: { id: membership.id },
        data: { leftAt },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'TEAM_MEMBER_REMOVED',
          entityType: 'TeamMembership',
          entityId: membership.id,
          before: {
            teamId,
            teamName: team.name,
            personnelId,
            personnelName: membership.personnel.fullName,
          },
          after: {
            leftAt: leftAt.toISOString(),
          },
        },
      });

      return {
        message: 'Team member removed successfully.',
        membershipId: membership.id,
        leftAt,
      };
    });
  }

  async remove(
    userId: string,
    campaignId: string,
    teamId: string,
    reason?: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'teams.delete',
    );

    const deletionReason = reason?.trim() || null;

    return this.prisma.$transaction(async (tx) => {
      const team = await this.assertTeamExists(
        tx,
        campaignId,
        teamId,
      );

      const deletedAt = new Date();

      const activeMemberships = await tx.teamMembership.findMany({
        where: {
          teamId,
          leftAt: null,
        },
        select: {
          id: true,
          personnelId: true,
        },
      });

      await tx.teamMembership.updateMany({
        where: {
          teamId,
          leftAt: null,
        },
        data: {
          leftAt: deletedAt,
        },
      });

      const updated = await tx.team.update({
        where: { id: teamId },
        data: {
          deletedAt,
          deletedBy: userId,
          deletionReason,
        },
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'TEAM_SOFT_DELETED',
          entityType: 'Team',
          entityId: teamId,
          before: {
            name: team.name,
            status: team.status,
            activeMembershipCount: activeMemberships.length,
          },
          after: {
            name: updated.name,
            deletedAt: deletedAt.toISOString(),
            deletionReason,
            closedMembershipCount: activeMemberships.length,
          },
        },
      });

      return {
        message: 'Team moved to the recycle bin.',
        team: updated,
      };
    });
  }
}
