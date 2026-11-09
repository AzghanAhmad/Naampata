"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Dropdown } from "@/components/ui";
import { userService } from "@/services/user.service";

/** Rulebook 8.3: in-app messages. The switches on the Notifications page only mute the optional ones. */
export function NotificationsBell() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: userService.listNotifications });
  const items = q.data ?? [];
  const unread = items.filter((n) => !n.read).length;
  return (
    <Dropdown
      label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      trigger={
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-canvas">
          <Bell className="h-5 w-5" aria-hidden />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white">{unread}</span>}
        </span>
      }
      items={[
        ...(items.length
          ? items.map((n) => ({
              label: <span className={n.read ? "" : "font-medium"}>{n.title}<span className="block text-xs font-normal text-muted">{n.body}</span></span>,
              href: n.href,
              onSelect: () => { void userService.markNotificationsRead().then(() => qc.invalidateQueries({ queryKey: ["notifications"] })); },
            }))
          : [{ label: "No notifications yet", disabled: true }]),
        "separator" as const,
        { label: "Notification settings", href: "/account/notifications" },
      ]}
    />
  );
}
