import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePersonnelDto } from './dto/create-personnel.dto';

@Injectable()
export class PersonnelService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertCampaignAccess(userId: string, campaignId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { campaignId_userId: { campaignId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('You do not have access to this campaign');
    }
    return membership;
  }

  async create(userId: string, campaignId: string, dto: CreatePersonnelDto) {
    await this.assertCampaignAccess(userId, campaignId);

    return this.prisma.personnel.create({
      data: {
        campaignId,
        fullName: dto.fullName.trim(),
        phone: dto.phone?.trim() || null,
        wardId: dto.wardId || null,
      },
      include: {
        ward: { select: { id: true, name: true } },
      },
    });
  }

  async findAll(userId: string, campaignId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    return this.prisma.personnel.findMany({
      where: { campaignId },
      include: {
        ward: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async remove(userId: string, campaignId: string, personnelId: string) {
    await this.assertCampaignAccess(userId, campaignId);

    const person = await this.prisma.personnel.findUnique({
      where: { id: personnelId },
    });

    if (!person || person.campaignId !== campaignId) {
      throw new NotFoundException('Personnel record not found in this campaign');
    }

    await this.prisma.personnel.delete({ where: { id: personnelId } });
    return { message: 'Personnel removed' };
  }
}