import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { CampaignPermissionsService } from '../campaign-access/campaign-permissions.service';

import { CreatePersonnelDto } from './dto/create-personnel.dto';
import { UpdatePersonnelDto } from './dto/update-personnel.dto';
import { PersonnelQueryDto } from './dto/personnel-query.dto';

const PERSONNEL_INCLUDE = {
  ward: {
    select: {
      id: true,
      code: true,
      name: true,
      constituency: {
        select: {
          id: true,
          name: true,
          county: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  },
  teamMemberships: {
    where: {
      leftAt: null,
      team: {
        deletedAt: null,
        status: 'ACTIVE',
      },
    },
    orderBy: {
      joinedAt: 'asc',
    },
    select: {
      id: true,
      joinedAt: true,
      team: {
        select: {
          id: true,
          name: true,
          status: true,
        },
      },
    },
  },
} satisfies Prisma.PersonnelInclude;

type PersonnelStatus = 'ACTIVE' | 'INACTIVE';

@Injectable()
export class PersonnelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CampaignPermissionsService,
  ) { }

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
  private comparablePhone(phone?: string | null): string | null {
    if (!phone) {
      return null;
    }

    const normalized = phone.replace(/[\s().-]/g, '');

    return /^\+?[1-9]\d{7,14}$/.test(normalized)
      ? normalized
      : null;
  }
  private normalizePhone(phone?: string | null): string | null {
    if (phone === undefined || phone === null || phone.trim() === '') {
      return null;
    }

    const normalized = phone.replace(/[\s().-]/g, '');

    if (!/^\+?[1-9]\d{7,14}$/.test(normalized)) {
      throw new BadRequestException(
        'Enter a valid phone number containing 8 to 15 digits.',
      );
    }

    return normalized;
  }

  private normalizeName(name: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');

    if (normalized.length < 2 || normalized.length > 100) {
      throw new BadRequestException(
        'Full name must contain between 2 and 100 characters.',
      );
    }

    return normalized;
  }

  private async assertCampaignExists(
    tx: Prisma.TransactionClient,
    campaignId: string,
  ) {
    const campaign = await tx.campaign.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        constituencyId: true,
        wards: {
          select: {
            wardId: true,
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found.');
    }

    return campaign;
  }

  /**
   * Validates a ward against the campaign's configured geographic scope.
   *
   * Explicit CampaignWard assignments take precedence.
   * If no explicit wards exist, constituencyId is used.
   * Campaigns without either restriction may use any valid ward.
   */
  private async assertWardWithinCampaign(
    tx: Prisma.TransactionClient,
    campaignId: string,
    wardId?: string | null,
  ): Promise<void> {
    if (!wardId) {
      return;
    }

    const campaign = await this.assertCampaignExists(tx, campaignId);

    const ward = await tx.ward.findUnique({
      where: { id: wardId },
      select: {
        id: true,
        constituencyId: true,
      },
    });

    if (!ward) {
      throw new NotFoundException('Selected ward was not found.');
    }

    if (campaign.wards.length > 0) {
      const allowedWardIds = new Set(
        campaign.wards.map((item) => item.wardId),
      );

      if (!allowedWardIds.has(wardId)) {
        throw new BadRequestException(
          'The selected ward is outside this campaign’s configured ward scope.',
        );
      }

      return;
    }

    if (
      campaign.constituencyId &&
      ward.constituencyId !== campaign.constituencyId
    ) {
      throw new BadRequestException(
        'The selected ward does not belong to this campaign’s constituency.',
      );
    }
  }

  /**
   * Checks for an existing personnel record with the same normalized phone.
   *
   * This check includes inactive records but excludes soft-deleted records.
   */
  private async assertPhoneAvailable(
    tx: Prisma.TransactionClient,
    campaignId: string,
    phone: string | null,
    excludePersonnelId?: string,
  ): Promise<void> {
    if (!phone) {
      return;
    }

    const existingRecords = await tx.personnel.findMany({
      where: {
        campaignId,
        deletedAt: null,
        phone: { not: null },
        ...(excludePersonnelId
          ? { id: { not: excludePersonnelId } }
          : {}),
      },
      select: {
        id: true,
        phone: true,
      },
    });

    const duplicate = existingRecords.some(
      (record) => this.comparablePhone(record.phone) === phone,
    );

    if (duplicate) {
      throw new ConflictException(
        'This phone number is already registered to another person in this campaign.',
      );
    }
  }

  async create(
    userId: string,
    campaignId: string,
    dto: CreatePersonnelDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.create',
    );

    const fullName = this.normalizeName(dto.fullName);
    const phone = this.normalizePhone(dto.phone);
    const wardId = dto.wardId || null;

    return this.prisma.$transaction(async (tx) => {
      await this.assertCampaignExists(tx, campaignId);

      await this.assertWardWithinCampaign(
        tx,
        campaignId,
        wardId,
      );

      await this.assertPhoneAvailable(
        tx,
        campaignId,
        phone,
      );

      const person = await tx.personnel.create({
        data: {
          campaignId,
          fullName,
          phone,
          wardId,
        },
        include: PERSONNEL_INCLUDE,
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'PERSONNEL_CREATED',
          entityType: 'Personnel',
          entityId: person.id,
          after: {
            fullName: person.fullName,
            phone: person.phone,
            wardId: person.wardId,
            status: person.status,
          },
        },
      });

      return person;
    });
  }

  /**
   * Returns a paginated personnel directory.
   *
   * Inactive personnel are included unless the caller filters by status.
   * Soft-deleted records are always excluded.
   */
  async findAll(
    userId: string,
    campaignId: string,

    query: PersonnelQueryDto,

  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.view',
    );

    const page = query.page || 1;
    const limit = query.limit || 25;
    const skip = (page - 1) * limit;

    const search = query.search?.trim();

    const where: Prisma.PersonnelWhereInput = {
      campaignId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.wardId ? { wardId: query.wardId } : {}),
      ...(query.teamId
        ? {
          teamMemberships: {
            some: {
              teamId: query.teamId,
              leftAt: null,
              team: {
                is: {
                  campaignId,
                  deletedAt: null,
                  status: 'ACTIVE',
                },
              },
            },
          },
        }
        : {}),
      ...(search
        ? {
          OR: [
            {
              fullName: {
                contains: search,
                mode: 'insensitive',
              },
            },
            {
              phone: {
                contains: search,
              },
            },
          ],
        }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.personnel.findMany({
        where,
        include: PERSONNEL_INCLUDE,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        skip,
        take: limit,
      }),
      this.prisma.personnel.count({ where }),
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
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.view',
    );

    const person = await this.prisma.personnel.findFirst({
      where: {
        id: personnelId,
        campaignId,
        deletedAt: null,
      },
      include: PERSONNEL_INCLUDE,
    });

    if (!person) {
      throw new NotFoundException(
        'Personnel record not found in this campaign.',
      );
    }

    return person;
  }

  async findDeleted(
    userId: string,
    campaignId: string,
    query: PersonnelQueryDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.restore',
    );

    const page = query.page || 1;
    const limit = query.limit || 25;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.PersonnelWhereInput = {
      campaignId,
      deletedAt: { not: null },
      ...(search
        ? {
          OR: [
            {
              fullName: {
                contains: search,
                mode: 'insensitive',
              },
            },
            {
              phone: {
                contains: search,
              },
            },
          ],
        }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.personnel.findMany({
        where,
        include: PERSONNEL_INCLUDE,
        orderBy: { deletedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.personnel.count({ where }),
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

  async update(
    userId: string,
    campaignId: string,
    personnelId: string,
    dto: UpdatePersonnelDto,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.update',
    );

    if (
      dto.fullName === undefined &&
      dto.phone === undefined &&
      dto.wardId === undefined
    ) {
      throw new BadRequestException(
        'Provide at least one field to update.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const person = await tx.personnel.findFirst({
        where: {
          id: personnelId,
          campaignId,
          deletedAt: null,
        },
      });

      if (!person) {
        throw new NotFoundException(
          'Personnel record not found in this campaign.',
        );
      }

      const fullName =
        dto.fullName !== undefined
          ? this.normalizeName(dto.fullName)
          : person.fullName;

      const phone =
        dto.phone !== undefined
          ? this.normalizePhone(dto.phone)
          : person.phone;

      const wardId =
        dto.wardId !== undefined
          ? dto.wardId
          : person.wardId;

      await this.assertWardWithinCampaign(
        tx,
        campaignId,
        wardId,
      );

      if (dto.phone !== undefined) {
        await this.assertPhoneAvailable(
          tx,
          campaignId,
          phone,
          personnelId,
        );
      }

      const updated = await tx.personnel.update({
        where: { id: personnelId },
        data: {
          fullName,
          phone,
          wardId,
        },
        include: PERSONNEL_INCLUDE,
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'PERSONNEL_UPDATED',
          entityType: 'Personnel',
          entityId: personnelId,
          before: {
            fullName: person.fullName,
            phone: person.phone,
            wardId: person.wardId,
          },
          after: {
            fullName: updated.fullName,
            phone: updated.phone,
            wardId: updated.wardId,
          },
        },
      });

      return updated;
    });
  }

  /**
   * Activation and deactivation are operational status changes.
   * Neither operation deletes the personnel record.
   */
  private async changeStatus(
    userId: string,
    campaignId: string,
    personnelId: string,
    status: PersonnelStatus,
  ) {
    const permission =
      status === 'INACTIVE'
        ? 'personnel.deactivate'
        : 'personnel.update';

    await this.assertCampaignPermission(
      userId,
      campaignId,
      permission,
    );

    return this.prisma.$transaction(async (tx) => {
      const person = await tx.personnel.findFirst({
        where: {
          id: personnelId,
          campaignId,
          deletedAt: null,
        },
      });

      if (!person) {
        throw new NotFoundException(
          'Personnel record not found in this campaign.',
        );
      }

      if (person.status === status) {
        return {
          message: `Personnel is already ${status.toLowerCase()}.`,
          personnel: person,
        };
      }

      const updated = await tx.personnel.update({
        where: { id: personnelId },
        data: { status },
        include: PERSONNEL_INCLUDE,
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action:
            status === 'ACTIVE'
              ? 'PERSONNEL_ACTIVATED'
              : 'PERSONNEL_DEACTIVATED',
          entityType: 'Personnel',
          entityId: personnelId,
          before: {
            fullName: person.fullName,
            status: person.status,
          },
          after: {
            fullName: updated.fullName,
            status: updated.status,
          },
        },
      });

      return {
        message: `Personnel ${status.toLowerCase()} successfully.`,
        personnel: updated,
      };
    });
  }

  async activate(
    userId: string,
    campaignId: string,
    personnelId: string,
  ) {
    return this.changeStatus(
      userId,
      campaignId,
      personnelId,
      'ACTIVE',
    );
  }

  async deactivate(
    userId: string,
    campaignId: string,
    personnelId: string,
  ) {
    return this.changeStatus(
      userId,
      campaignId,
      personnelId,
      'INACTIVE',
    );
  }

  /**
   * Soft deletion preserves activity assignments and attendance.
   */
  async remove(
    userId: string,
    campaignId: string,
    personnelId: string,
    reason?: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.delete',
    );

    const deletionReason = reason?.trim() || null;

    return this.prisma.$transaction(async (tx) => {
      const person = await tx.personnel.findFirst({
        where: {
          id: personnelId,
          campaignId,
        },
      });

      if (!person) {
        throw new NotFoundException(
          'Personnel record not found in this campaign.',
        );
      }

      if (person.deletedAt) {
        throw new ConflictException(
          'Personnel record has already been deleted.',
        );
      }

      const deletedAt = new Date();

      const updated = await tx.personnel.update({
        where: { id: personnelId },
        data: {
          deletedAt,
          deletedBy: userId,
          deletionReason,
        },
        include: PERSONNEL_INCLUDE,
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'PERSONNEL_SOFT_DELETED',
          entityType: 'Personnel',
          entityId: personnelId,
          before: {
            fullName: person.fullName,
            status: person.status,
            deletedAt: null,
          },
          after: {
            fullName: updated.fullName,
            status: updated.status,
            deletedAt: updated.deletedAt?.toISOString() ?? null,
            deletionReason: updated.deletionReason,
          },
        },
      });

      return {
        message: 'Personnel moved to the recycle bin.',
        personnel: updated,
      };
    });
  }

  async restore(
    userId: string,
    campaignId: string,
    personnelId: string,
  ) {
    await this.assertCampaignPermission(
      userId,
      campaignId,
      'personnel.restore',
    );

    return this.prisma.$transaction(async (tx) => {
      const person = await tx.personnel.findFirst({
        where: {
          id: personnelId,
          campaignId,
        },
      });

      if (!person || !person.deletedAt) {
        throw new NotFoundException(
          'Deleted personnel record not found in this campaign.',
        );
      }

      const deletedAtBeforeRestore = person.deletedAt;

      if (!person) {
        throw new NotFoundException(
          'Deleted personnel record not found in this campaign.',
        );
      }

      await this.assertPhoneAvailable(
        tx,
        campaignId,
        this.comparablePhone(person.phone),
        personnelId,
      );

      await this.assertWardWithinCampaign(
        tx,
        campaignId,
        person.wardId,
      );

      const restored = await tx.personnel.update({
        where: { id: personnelId },
        data: {
          deletedAt: null,
          deletedBy: null,
          deletionReason: null,
        },
        include: PERSONNEL_INCLUDE,
      });

      await tx.campaignAuditEvent.create({
        data: {
          campaignId,
          actorUserId: userId,
          action: 'PERSONNEL_RESTORED',
          entityType: 'Personnel',
          entityId: personnelId,
          before: {
            fullName: person.fullName,
            deletedAt: person.deletedAt?.toISOString(),
            deletionReason: person.deletionReason,
          },
          after: {
            fullName: restored.fullName,
            deletedAt: null,
            status: restored.status,
          },
        },
      });

      return {
        message: 'Personnel restored successfully.',
        personnel: restored,
      };
    });
  }
}