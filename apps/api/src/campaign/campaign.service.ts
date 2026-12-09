import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';

@Injectable()
export class CampaignService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateCampaignDto) {
    let organization = await this.prisma.organization.findFirst({
      where: {
        campaigns: {
          some: {
            memberships: {
              some: { userId },
            },
          },
        },
      },
    });

    if (!organization) {
      organization = await this.prisma.organization.create({
        data: {
          name: `${dto.name} Org`,
          slug: `org-${Date.now()}`,
        },
      });
    }

    const constituencyId = dto.constituencyId?.trim() || null;

    // Prefer wardIds, but accept the legacy wardId field.
    const wardIds = [
      ...new Set(
        (dto.wardIds?.length
          ? dto.wardIds
          : dto.wardId
            ? [dto.wardId]
            : []
        ).filter(Boolean),
      ),
    ];

    return this.prisma.$transaction(async (tx) => {
      if (wardIds.length > 0) {
        const existingWards = await tx.ward.findMany({
          where: { id: { in: wardIds } },
          select: { id: true },
        });

        const existingIds = new Set(existingWards.map((ward) => ward.id));
        const missingIds = wardIds.filter((id) => !existingIds.has(id));

        if (missingIds.length > 0) {
          throw new BadRequestException(
            `The following ward IDs do not exist: ${missingIds.join(', ')}`,
          );
        }
      }

      const campaign = await tx.campaign.create({
        data: {
          organizationId: organization.id,
          name: dto.name,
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

      await tx.membership.create({
        data: {
          campaignId: campaign.id,
          userId,
          role: 'ADMIN',
        },
      });

      return tx.campaign.findUniqueOrThrow({
        where: { id: campaign.id },
        include: {
          organization: {
            select: { name: true },
          },
          wards: {
            include: {
              ward: {
                include: {
                  constituency: {
                    include: { county: true },
                  },
                },
              },
            },
          },
          _count: {
            select: {
              personnel: true,
              activities: true,
            },
          },
        },
      });
    });
  }

  async findAllForUser(userId: string) {
    return this.prisma.campaign.findMany({
      where: { memberships: { some: { userId } } },
      include: {
        organization: { select: { name: true } },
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
        _count: {
          select: {
            personnel: true,
            activities: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(userId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        organization: true,
        constituency: true,
        wards: {
          include: {
            ward: {
              include: {
                constituency: {
                  include: { county: true },
                },
              },
            },
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        campaignId_userId: { campaignId, userId },
      },
    });

    if (!membership) {
      throw new ForbiddenException(
        'You do not have access to this campaign',
      );
    }

    return campaign;
  }
}
