"use client";

import { KeyRound } from "lucide-react";
import { Skeleton } from "@/components/ui";
import { NewPasswordForm } from "./new-password-form";
import { FlowExpired } from "./flow-expired";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep } from "./use-auth-step";
import { authService } from "@/services/auth.service";
import { AL_TEXT } from "@/constants/auth";

/**
 * AL 3.8.1: the leaked-password check failed at sign-in. One screen only, no way to skip it — no
 * links out, no cancel. Saving ends every other session and sends one security notification.
 */
export function ForcedPasswordView() {
  const go = useAuthStep();
  const { flow, hydrated } = useAuthFlow();
  if (!hydrated) return <Skeleton className="h-64 rounded-2xl" />;
  if (!flow || flow.kind !== "FORCED_PASSWORD") return <FlowExpired />;
  const { token, returnTo } = flow;
  return (
    <div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-warning">
        <KeyRound className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">Choose a new password</h1>
      <p className="mt-2 text-meta">{AL_TEXT.leakedPassword}</p>
      <NewPasswordForm className="mt-8" submitLabel="Save" onSubmit={async (password) => go(await authService.completeForcedPasswordChange(token, password), { returnTo })} />
    </div>
  );
}
