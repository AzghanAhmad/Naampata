"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Dropdown } from "@/components/ui";
import { notificationsService } from "@/services/notifications.service";
import { useAuthStore } from "@/stores/auth.store";

const POLL_MS = 60_000;

/** Rulebook 8.3: in-app messages. The switches on the Notifications page only mute the optional ones. */
export function NotificationsBell() {
  const qc = useQueryClient();
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  // The unread count is the only thing polled, and only while signed in; the list reloads when it changes.
  const count = useQuery({ queryKey: ["notifications", "unread-count"], queryFn: notificationsService.unreadCount, enabled: signedIn, refetchInterval: signedIn ? POLL_MS : false });
  const unread = count.data ?? 0;
  const list = useQuery({ queryKey: ["notifications", "list", unread], queryFn: () => notificationsService.list({ limit: 8 }), enabled: signedIn });
  const items = list.data?.items ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const read = useMutation({ mutationFn: notificationsService.markRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: notificationsService.markAllRead, onSuccess: refresh });

  return (
    <Dropdown
      label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      trigger={
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-canvas">
          <Bell className="h-5 w-5" aria-hidden />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
        </span>
      }
      items={[
        ...(list.isLoading
          ? [{ label: "Loading…", disabled: true }]
          : list.isError
            ? [{ label: "Couldn't load notifications. Tap to retry", onSelect: () => void list.refetch() }]
            : items.length
              ? items.map((n) => ({
                  label: (
                    <span className={n.read ? "" : "font-medium"}>
                      {n.title}
                      <span className="block text-xs font-normal text-muted">{n.body}</span>
                    </span>
                  ),
                  href: n.href || undefined,
                  onSelect: () => {
                    if (!n.read) read.mutate(n.id);
                  },
                }))
              : [{ label: "No notifications yet", disabled: true }]),
        ...(unread > 0 ? [{ label: "Mark all as read", onSelect: () => readAll.mutate() }] : []),
        "separator" as const,
        { label: "Notification settings", href: "/account/notifications" },
      ]}
    />
  );
}
