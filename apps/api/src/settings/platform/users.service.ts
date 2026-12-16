import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PlatformRole, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdatePlatformRoleDto } from '../dto/update-platform-role.dto';

export interface PlatformUserListQuery {
  search?: string;
  role?: PlatformRole;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class PlatformUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PlatformUserListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    const where: Prisma.UserWhereInput = {};

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { email: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (query.role) {
      where.platformRole = query.role;
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
          platformRole: true,
          emailVerifiedAt: true,
          createdAt: true,
          _count: { select: { memberships: true } },
        },
      }),
    ]);

    return {
      data: rows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        isActive: u.isActive,
        platformRole: u.platformRole,
        emailVerifiedAt: u.emailVerifiedAt,
        createdAt: u.createdAt,
        campaignCount: u._count.memberships,
      })),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async setPlatformRole(targetUserId: string, dto: UpdatePlatformRoleDto) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, platformRole: true },
    });

    if (!target) throw new NotFoundException('User not found.');

    if (target.platformRole === dto.platformRole) {
      return {
        id: target.id,
        platformRole: target.platformRole,
        changed: false,
      };
    }

    // Refuse to demote the last remaining super admin.
    if (
      target.platformRole === PlatformRole.SUPER_ADMIN &&
      dto.platformRole !== PlatformRole.SUPER_ADMIN
    ) {
      const remaining = await this.prisma.user.count({
        where: {
          platformRole: PlatformRole.SUPER_ADMIN,
          isActive: true,
          id: { not: target.id },
        },
      });
      if (remaining === 0) {
        throw new BadRequestException(
          'Cannot remove the last active platform super admin.',
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { platformRole: dto.platformRole },
      select: { id: true, platformRole: true },
    });

    return { ...updated, changed: true };
  }
}