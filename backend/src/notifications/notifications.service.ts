import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { NotificationSource, NotificationType, UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';

type NotificationEvent = {
  type: NotificationType;
  sourceType: NotificationSource;
  sourceId: string;
  dedupeKey: string;
  title: string;
  message: string;
  hrefByRole?: Partial<Record<UserRole, string>>;
};

const notificationTypes = Object.values(NotificationType);
const internalHrefPattern = /^#[a-z0-9-]{1,80}$/;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string, query: NotificationsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const where = {
      recipientId: userId,
      ...(query.unreadOnly && { readAt: null }),
    };
    const [total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { recipientId: userId, readAt: null } }),
    ]);
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    });

    return { items, total, unreadCount, page, pageSize, totalPages };
  }

  async markRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientId: userId },
      select: { id: true, readAt: true },
    });
    if (!notification) throw new NotFoundException('Không tìm thấy thông báo');
    return notification;
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  async getPreferences(userId: string) {
    const saved = await this.prisma.notificationPreference.findMany({
      where: { userId },
      select: { type: true, enabled: true },
    });
    const savedByType = new Map(saved.map(({ type, enabled }) => [type, enabled]));
    return notificationTypes.map((type) => ({
      type,
      enabled: savedByType.get(type) ?? true,
    }));
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    const types = dto.preferences.map(({ type }) => type);
    if (new Set(types).size !== types.length) {
      throw new BadRequestException('Không gửi lặp loại thông báo trong cùng yêu cầu');
    }

    await this.prisma.$transaction(dto.preferences.map(({ type, enabled }) =>
      this.prisma.notificationPreference.upsert({
        where: { userId_type: { userId, type } },
        create: { userId, type, enabled },
        update: { enabled },
      }),
    ));
    return this.getPreferences(userId);
  }

  async notifyRoles(roles: UserRole[], event: NotificationEvent) {
    try {
      const recipients = await this.prisma.user.findMany({
        where: { role: { in: roles }, isActive: true },
        select: { id: true, role: true },
      });
      await this.createForRecipients(recipients, event);
    } catch (error) {
      this.logDispatchFailure(event, error);
    }
  }

  async notifyStudentAndParents(studentId: string, event: NotificationEvent) {
    try {
      const parentLinks = await this.prisma.parentStudent.findMany({
        where: { studentId },
        select: { parentId: true },
      });
      const recipients = await this.prisma.user.findMany({
        where: {
          id: { in: [studentId, ...parentLinks.map(({ parentId }) => parentId)] },
          isActive: true,
        },
        select: { id: true, role: true },
      });
      await this.createForRecipients(recipients, event);
    } catch (error) {
      this.logDispatchFailure(event, error);
    }
  }

  async notifyUsers(userIds: string[], event: NotificationEvent) {
    try {
      const recipients = await this.prisma.user.findMany({
        where: { id: { in: [...new Set(userIds)] }, isActive: true },
        select: { id: true, role: true },
      });
      await this.createForRecipients(recipients, event);
    } catch (error) {
      this.logDispatchFailure(event, error);
    }
  }

  private async createForRecipients(
    recipients: { id: string; role: UserRole }[],
    event: NotificationEvent,
  ) {
    if (recipients.length === 0) return;
    const disabledPreferences = await this.prisma.notificationPreference.findMany({
      where: {
        userId: { in: recipients.map(({ id }) => id) },
        type: event.type,
        enabled: false,
      },
      select: { userId: true },
    });
    const disabledIds = new Set(disabledPreferences.map(({ userId }) => userId));
    const data = recipients
      .filter(({ id }) => !disabledIds.has(id))
      .map(({ id, role }) => {
        const requestedHref = event.hrefByRole?.[role];
        const href = requestedHref && internalHrefPattern.test(requestedHref)
          ? requestedHref
          : null;
        return {
          recipientId: id,
          type: event.type,
          sourceType: event.sourceType,
          sourceId: event.sourceId,
          dedupeKey: event.dedupeKey,
          title: event.title,
          message: event.message,
          href,
        };
      });
    if (data.length > 0) {
      await this.prisma.notification.createMany({ data, skipDuplicates: true });
    }
  }

  private logDispatchFailure(event: NotificationEvent, error: unknown) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : 'unknown';
    this.logger.warn(`Notification dispatch failed for ${event.type} (${code})`);
  }
}
