"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Smartphone } from "lucide-react";
import { Badge, Button, Card, CardHeader, ConfirmDialog, ErrorState, Skeleton, toast } from "@/components/ui";
import { userService } from "@/services/user.service";
import { authErrorText } from "@/features/auth/errors";
import { useSignOut } from "./use-sign-out";
import { AL } from "@/constants/auth";
import { formatDate } from "@/lib/format";
import type { Session } from "@/types/user";

/**
 * AL 3.6 / AL 4.6 "Where you're signed in": icon (phone/web) · label as reported by the platform ·
 * approximate city · "Active now" or "Last active [date]" · "This device" tag · "Sign out" per row.
 * Bottom: "Sign out of all other devices" with a confirm dialog. Ending a session also drops that
 * device's known-device key, so its next sign-in is alerted (AL 10.1).
 */
export function SessionsCard() {
  const qc = useQueryClient();
  const signOutHere = useSignOut();
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmOne, setConfirmOne] = useState<Session | null>(null);
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: userService.sessions });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["sessions"] });
  const end = useMutation({
    mutationFn: userService.endSession,
    onSuccess: () => {
      void invalidate();
      setConfirmOne(null);
      toast.success("Signed out of that device");
    },
    onError: (e) => toast.error(authErrorText(e)),
  });
  const endOthers = useMutation({
    mutationFn: userService.endOtherSessions,
    onSuccess: () => {
      void invalidate();
      setConfirmAll(false);
      toast.success("Signed out of all other devices");
    },
    onError: (e) => toast.error(authErrorText(e)),
  });
  const others = sessions.data?.filter((s) => !s.current).length ?? 0;

  return (
    <Card>
      <div id="sessions" className="scroll-mt-24" />
      <CardHeader title="Where you're signed in" description={`A session ends when you sign out, or after ${AL.SESSION_IDLE_DAYS} days without use.`} />
      {sessions.isLoading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : sessions.isError ? (
        <ErrorState onRetry={() => sessions.refetch()} />
      ) : (
        <ul className="divide-y divide-line">
          {sessions.data?.map((s) => (
            <li key={s.id} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700" aria-label={s.platform === "APP" ? "App" : "Web"}>
                {s.platform === "APP" ? <Smartphone className="h-5 w-5" aria-hidden /> : <Globe className="h-5 w-5" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {s.label}
                  {s.current && (
                    <Badge tone="success" className="ml-2">
                      This device
                    </Badge>
                  )}
                </p>
                <p className="text-caption">
                  {s.city} · {s.current ? "Active now" : `Last active ${formatDate(s.lastActiveAt)}`}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => (s.current ? signOutHere() : setConfirmOne(s))}>
                Sign out
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end border-t border-line px-5 py-4">
        <Button variant="outline" size="sm" disabled={others === 0} onClick={() => setConfirmAll(true)}>
          Sign out of all other devices
        </Button>
      </div>
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        onConfirm={() => endOthers.mutate()}
        loading={endOthers.isPending}
        title="Sign out of all other devices?"
        description={`This signs you out of ${others} other ${others === 1 ? "device" : "devices"}. You stay signed in here.`}
        confirmLabel="Sign out"
        tone="danger"
      />
      <ConfirmDialog
        open={!!confirmOne}
        onClose={() => setConfirmOne(null)}
        onConfirm={() => confirmOne && end.mutate(confirmOne.id)}
        loading={end.isPending}
        title="Sign out of this device?"
        description={confirmOne ? `${confirmOne.label} · ${confirmOne.city}` : undefined}
        confirmLabel="Sign out"
      />
    </Card>
  );
}
