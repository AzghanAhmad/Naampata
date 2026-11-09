"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button, Notice, Skeleton } from "@/components/ui";
import { userService } from "@/services/user.service";
import { authErrorText } from "@/features/auth/errors";

/**
 * Rulebook 8.12.5: the visible "Unsubscribe" link switches the person to no AT ONCE — no sign-in and
 * no "are you sure?" step. Turning the switch back on later is a new consent record (AL 13).
 */
export function UnsubscribeView() {
  const token = useSearchParams().get("token") ?? "";
  const run = useMutation({ mutationFn: userService.unsubscribeMarketing });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run.mutate(token);
  }, [run, token]);

  if (run.isError) {
    return (
      <Notice tone="danger" title="We couldn't unsubscribe you" action={<Button size="sm" variant="outline" onClick={() => run.mutate(token)}>Try again</Button>}>
        {authErrorText(run.error)}
      </Notice>
    );
  }
  if (!run.isSuccess) return <Skeleton className="h-20 rounded-2xl" />;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-5">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
      <div>
        <p>You won&apos;t get news and offers from NAAMPATA by email any more. Account and security emails still arrive.</p>
        <p className="mt-2 text-caption">
          Changed your mind? Turn it back on in{" "}
          <Link href="/account/notifications" className="font-medium text-brand-600 hover:underline">
            Settings → Notifications
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
