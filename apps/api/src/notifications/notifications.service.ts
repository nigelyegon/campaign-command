import { Injectable, NotFoundException } from '@nestjs/common';
import {
  NotificationType,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export interface NotificationListQuery {
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a notification for one user. Respects mutedTypes; in-app is the
   * only channel in this version so a muted type results in a no-op.
   * Safe to call from any other service.
   */
  async notify(input: CreateNotificationInput) {
    const prefs = await this.prisma.notificationPreference.findUnique({
      where: { userId: input.userId },
      select: { inAppEnabled: true, mutedTypes: true },
    });

    if (prefs?.inAppEnabled === false) return null;
    if (prefs?.mutedTypes?.includes(input.type)) return null;

    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        metadata: input.metadata ?? undefined,
      },
    });
  }

  async notifyMany(userIds: string[], input: Omit<CreateNotificationInput, 'userId'>) {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return [];
    return Promise.all(unique.map((userId) => this.notify({ ...input, userId })));
  }

  async list(userId: string, query: NotificationListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: rows,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { count };
  }

  async markRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true, readAt: true },
    });

    if (!notification) throw new NotFoundException('Notification not found.');

    if (notification.readAt) {
      return { id: notification.id, readAt: notification.readAt, changed: false };
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
      select: { id: true, readAt: true },
    });

    return { ...updated, changed: true };
  }

  async markAllRead(userId: string) {
    const now = new Date();
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now },
    });
    return { updated: result.count };
  }

  async getPreference(userId: string) {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (existing) return existing;

    return this.prisma.notificationPreference.create({
      data: { userId },
    });
  }

  async updatePreference(
    userId: string,
    dto: {
      inAppEnabled?: boolean;
      emailEnabled?: boolean;
      mutedTypes?: NotificationType[];
    },
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...dto },
      update: dto,
    });
  }
}