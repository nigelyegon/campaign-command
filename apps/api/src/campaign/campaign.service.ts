import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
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

  // Convert empty strings to null for optional UUID columns.
  const constituencyId =
    dto.constituencyId?.trim() || null;

  const wardId =
    dto.wardId?.trim() || null;

  return this.prisma.$transaction(async (tx) => {
    const campaign = await tx.campaign.create({
      data: {
        organizationId: organization.id,
        name: dto.name,
        positionType: dto.positionType,
        electionYear: dto.electionYear,
        constituencyId,
        wardId,
        status: "ACTIVE",
      },
    });

    await tx.membership.create({
      data: {
        campaignId: campaign.id,
        userId,
        role: "ADMIN",
      },
    });

    // Return the same response structure as findAllForUser().
    return tx.campaign.findUniqueOrThrow({
      where: { id: campaign.id },
      include: {
        organization: {
          select: { name: true },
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
        _count: { select: { personnel: true, activities: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(userId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { organization: true, constituency: true, ward: true }
    });

    if (!campaign) throw new NotFoundException('Campaign not found');

    const membership = await this.prisma.membership.findUnique({
      where: { campaignId_userId: { campaignId, userId } }
    });

    if (!membership) throw new ForbiddenException('You do not have access to this campaign');

    return campaign;
  }
}