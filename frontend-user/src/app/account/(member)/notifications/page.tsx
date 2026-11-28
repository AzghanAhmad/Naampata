"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { Button, Card, ErrorState, TableSkeleton, toast } from "@/components/ui";
import { Switch } from "@/features/account/switch";
import { userService } from "@/services/user.service";
import { notificationsService } from "@/services/notifications.service";
import { useAuthStore } from "@/stores/auth.store";
import { authErrorText } from "@/features/auth/errors";
import { AL_TEXT } from "@/constants/auth";
import { DecidedByLine } from "@/features/legal/decided-by-line";
import type { NotificationCategory } from "@/types/user";

/**
 * Rulebook 8.3.1 (AL 4.5): ONE notifications page, one switch per category in a fixed order, the
 * marketing-email switch last. Every switch starts ON except marketing, which starts as chosen at join.
 */
export default function NotificationsPage() {
  const qc = useQueryClient();
  const { user, patchUser } = useAuthStore();
  const prefs = useQuery({ queryKey: ["notification-prefs"], queryFn: userService.notificationPrefs });
  const update = useMutation({
    mutationFn: (v: { key: NotificationCategory; enabled: boolean }) => userService.updateNotificationPref(v.key, v.enabled),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notification-prefs"] }),
    onError: (e) => toast.error("Couldn't save that change", authErrorText(e)),
  });
  // AL 10.2 / Rulebook 8.12.2: each yes or no is a new consent record with the wording shown (AL 13).
  const marketing = useMutation({
    mutationFn: (v: boolean) => userService.setMarketing(v, AL_TEXT.marketingSwitch),
    onSuccess: (_, v) => patchUser({ marketingOptIn: v }),
    onError: (e) => toast.error("Couldn't save that change", authErrorText(e)),
  });
  const recent = useQuery({ queryKey: ["notifications", "recent"], queryFn: () => notificationsService.list({ limit: 20 }) });
  const readAll = useMutation({
    mutationFn: notificationsService.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
    onError: (e) => toast.error("Couldn't mark them as read", authErrorText(e)),
  });
  const messages = recent.data?.items ?? [];
  // Rulebook 8.12.3: Unverified, Restricted, Suspended and Deletion-pending accounts never get it.
  // TODO(spec): neither AL nor Rulebook 8.12 words the hint shown for that case; the line below is ours.
  const marketingHeld = user && (!user.emailVerified || user.state !== "ACTIVE");

  return (
    <>
      <PageHeader title="Notifications" />
      <Card className="overflow-hidden">
        {prefs.isLoading ? (
          <TableSkeleton rows={8} cols={2} />
        ) : prefs.isError ? (
          <ErrorState onRetry={() => prefs.refetch()} />
        ) : (
          <ul className="divide-y divide-line">
            {prefs.data?.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="text-sm font-medium">{p.label}</p>
                  <p className="text-caption">{p.description}</p>
                </div>
                <Switch label={p.label} checked={p.enabled} disabled={!!p.locked || (update.isPending && update.variables?.key === p.key)} onChange={(v) => update.mutate({ key: p.key, enabled: v })} />
              </li>
            ))}
            <li className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium">{AL_TEXT.marketingSwitch}</p>
                <p className="text-caption">
                  {marketingHeld ? "Saved. News emails start once your account is verified and in good standing." : "Every news email has a one-click unsubscribe."}
                </p>
              </div>
              <Switch label={AL_TEXT.marketingSwitch} checked={!!user?.marketingOptIn} disabled={marketing.isPending} onChange={(v) => marketing.mutate(v)} />
            </li>
          </ul>
        )}
      </Card>
      <p className="mt-4 text-caption">{AL_TEXT.notificationsLocked}</p>
      <div className="mt-8 mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Recent messages</h2>
        {messages.some((n) => !n.read) && (
          <Button variant="ghost" size="sm" loading={readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        )}
      </div>
      <Card className="overflow-hidden">
        {recent.isLoading ? (
          <TableSkeleton rows={3} cols={1} />
        ) : recent.isError ? (
          <ErrorState onRetry={() => recent.refetch()} />
        ) : (
        <ul className="divide-y divide-line">
          {messages.map((n) => (
            <li key={n.id} className="px-5 py-3">
              <p className={n.read ? "text-sm" : "text-sm font-medium"}>{n.title}</p>
              <p className="text-caption">{n.body}{n.category === null ? " (can't be turned off)" : ""}</p>
              <DecidedByLine decidedBy={n.decidedBy} />
            </li>
          ))}
          {messages.length === 0 && <li className="px-5 py-4 text-caption">No messages yet.</li>}
        </ul>
        )}
      </Card>
    </>
  );
}
