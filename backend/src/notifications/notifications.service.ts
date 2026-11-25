import { Injectable, NotFoundException } from "@nestjs/common";
import { NotificationCategory } from "@prisma/client";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationQueryDto } from "./dto/notification-query.dto";
import { isLockedCategory } from "./notifications.constants";

export interface NotifyInput {
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string;
}

/** In-app notifications. `notify` is the contract other modules rely on; keep its signature stable. */
@Injectable()
export class NotificationsService {
  constructor(protected readonly prisma: PrismaService) {}

  /** Creates an in-app notification unless the user switched that category off. Security and account notices always arrive. */
  async notify(userId: string, input: NotifyInput): Promise<void> {
    if (!isLockedCategory(input.category)) {
      const pref = await this.prisma.notificationPreference.findUnique({ where: { userId_category: { userId, category: input.category } } });
      if (pref && !pref.inApp) return;
    }
    await this.prisma.notification.create({ data: { userId, category: input.category, title: input.title, body: input.body, href: input.href } });
  }

  async list(userId: string, query: NotificationQueryDto) {
    const where = { userId, ...(query.unread ? { readAt: null } : {}) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({ where, orderBy: orderByOf(query, ["createdAt"] as const, "createdAt"), ...pageArgs(query) }),
      this.prisma.notification.count({ where }),
    ]);
    return paginated(
      rows.map((n) => ({ id: n.id, category: n.category, title: n.title, body: n.body, href: n.href, read: !!n.readAt, readAt: n.readAt, createdAt: n.createdAt })),
      total,
      query,
    );
  }

  async markRead(userId: string, id: string) {
    const res = await this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (res.count === 0) {
      const exists = await this.prisma.notification.findFirst({ where: { id, userId }, select: { id: true } });
      if (!exists) throw new NotFoundException("Notification not found.");
    }
    return { id, read: true };
  }

  async markAllRead(userId: string) {
    const res = await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: res.count };
  }

  async unreadCount(userId: string) {
    return { count: await this.prisma.notification.count({ where: { userId, readAt: null } }) };
  }
}
