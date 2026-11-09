"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { Button, Notice, Skeleton } from "@/components/ui";
import { FlowExpired } from "./flow-expired";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
import { authService } from "@/services/auth.service";
import { formatDate } from "@/lib/format";

/**
 * AL 3.11 / Rulebook 11.2.3.1: a deletion-pending account reached by a FRESH sign-in (password + code,
 * or Google/Apple). The person is asked to confirm they mean to stay. Recovery returns the account to
 * the state it held when deletion was asked for; a restriction keeps its original end date (AL 5.1).
 * DL 4.3: "Welcome back." and one Restore button; leaving the screen signs out and the deletion keeps running (DL 3.8).
 * DL 3.9.2: a held deletion can be recovered for as long as the hold lasts.
 */
export function RecoverView() {
  const router = useRouter();
  const go = useAuthStep();
  const { flow, clear, hydrated } = useAuthFlow();
  const recover = useMutation({
    mutationFn: (token: string) => authService.recoverAccount(token),
    onSuccess: (step) => go(step, { returnTo: "/account" }),
  });
  if (!hydrated) return <Skeleton className="h-64 rounded-2xl" />;
  if (!flow || flow.kind !== "RECOVER") return <FlowExpired />;
  const { deletion, recoveryToken } = flow;

  return (
    <div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <LifeBuoy className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">Welcome back.</h1>
      {deletion.kind === "HELD" || !deletion.recoverUntil ? (
        // Rulebook 11.2.3: a held deletion's window starts when the hold clears.
        <p className="mt-2 text-meta">You asked to delete this account. Your deletion will finish once this is settled. The 30 days start the day the hold clears, and we will tell you the new date.</p>
      ) : (
        <p className="mt-2 text-meta">You asked to delete this account. It will be deleted after {formatDate(deletion.recoverUntil)} unless you keep it.</p>
      )}
      {recover.isError && <Notice tone="danger" className="mt-4">{authErrorText(recover.error)}</Notice>}
      <div className="mt-8 flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="flex-1" loading={recover.isPending} onClick={() => recover.mutate(recoveryToken)}>
          Restore
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="flex-1"
          disabled={recover.isPending}
          onClick={() => {
            clear();
            router.replace("/");
          }}
        >
          Not now
        </Button>
      </div>
    </div>
  );
}
