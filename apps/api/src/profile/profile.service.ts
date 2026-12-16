import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Return the user + profile. Creates an empty profile row on first access
   * so the frontend always gets a consistent shape.
   */
  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        platformRole: true,
        emailVerifiedAt: true,
        createdAt: true,
        updatedAt: true,
        profile: true,
      },
    });

    if (!user) throw new NotFoundException('User not found.');

    if (!user.profile) {
      const profile = await this.prisma.profile.create({
        data: { userId },
      });
      return { ...user, profile };
    }

    return user;
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const { name, ...profileFields } = dto;

    return this.prisma.$transaction(async (tx) => {
      if (name !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: { name: name.trim() },
        });
      }

      // Upsert so first-time updates work even if the profile row doesn't exist yet.
      const profile = await tx.profile.upsert({
        where: { userId },
        create: { userId, ...profileFields },
        update: profileFields,
      });

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
          platformRole: true,
          emailVerifiedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return { ...user, profile };
    });
  }
}
