import { api, type Page } from "@/lib/api-client";
import type { AppNotification } from "@/types/engagement";
import type { NotificationCategory } from "@/types/user";

/** `GET /notifications` item (backend `NotificationsService.list`). */
interface ApiNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  read: boolean;
  createdAt: string;
}

/** Account and Security notices cannot be muted (Rulebook 8.3.1.2): the screen marks them with a null category. */
const LOCKED: readonly NotificationCategory[] = ["ACCOUNT", "SECURITY"];

function map(n: ApiNotification): AppNotification {
  return { id: n.id, category: LOCKED.includes(n.category) ? null : n.category, title: n.title, body: n.body, href: /^\/reviews\//.test(n.href ?? "") ? "/account/reviews" : (n.href ?? ""), read: n.read, createdAt: n.createdAt };
}

export const notificationsService = {
  /** Newest first, paginated by the API. `unread` narrows to unread messages. */
  async list(opts: { page?: number; limit?: number; unread?: boolean } = {}): Promise<Page<AppNotification>> {
    const res = await api.page<ApiNotification>("/notifications", { query: { page: opts.page ?? 1, limit: opts.limit ?? 20, unread: opts.unread ? true : undefined } });
    return { items: res.items.map(map), meta: res.meta };
  },
  async unreadCount(): Promise<number> {
    return (await api.get<{ count: number }>("/notifications/unread-count")).count;
  },
  async markRead(id: string): Promise<void> {
    await api.patch(`/notifications/${id}/read`);
  },
  async markAllRead(): Promise<void> {
    await api.patch("/notifications/read-all");
  },
};
