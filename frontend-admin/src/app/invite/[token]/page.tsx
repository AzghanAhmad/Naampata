"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Button, Field, Notice, PasswordInput } from "@/components/ui";
import { TwoFactorEnrol } from "@/features/auth/components/two-factor-setup";
import { ADMIN_PASSWORD_MAX, ADMIN_PASSWORD_MIN } from "@/features/auth/schemas/login.schema";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/stores/session.store";
import { firstAllowedHref } from "@/constants/nav";
import { ApiError, errorMessage } from "@/lib/api-client";
import type { SignInResult, TwoFactorSetup } from "@/types/admin";

/**
 * AP 3.5: the emailed link (valid 24 hours) lets a new admin set a password and 2FA, then they are Active and signed in.
 * The API has no "look at this link" call, so the link is checked when the password is sent: a used, expired or invalid
 * link is refused there with its reason.
 */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const setSession = useSessionStore((s) => s.setSession);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [done, setDone] = useState<SignInResult | null>(null);

  const accept = useMutation({
    mutationFn: () => authService.acceptInvite(token, password),
    onSuccess: (r) => {
      if ("session" in r) {
        // Two-step sign-in is off: the invite signs the new admin straight in.
        setSession(r.session);
        router.replace(firstAllowedHref(r.session.permissions));
      } else {
        setSetup(r);
      }
    },
  });
  const confirmCode = useMutation({
    mutationFn: (code: string) => authService.confirmSetup((setup as TwoFactorSetup).setupToken, code),
    onSuccess: (result) => {
      setSession(result.session);
      setPassword("");
      setConfirm("");
      setSetup(null);
      if (result.recoveryCode) setDone(result);
      else router.replace(firstAllowedHref(result.session.permissions));
    },
  });

  const tooShort = password.length > 0 && password.length < ADMIN_PASSWORD_MIN;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= ADMIN_PASSWORD_MIN && confirm === password && !accept.isPending;
  const linkGone = accept.error instanceof ApiError && accept.error.status === 400;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h1 className="text-section-title">Join the NAAMPATA panel</h1>
        {done?.recoveryCode ? (
          <div className="space-y-5">
            <Notice tone="warning" title="Save your recovery code now">This code is shown once. Keep it offline.</Notice>
            <p className="rounded-xl border border-dashed border-navy-600 bg-navy-50 p-4 text-center font-mono text-lg font-semibold tracking-widest text-navy-900 select-all">{done.recoveryCode}</p>
            <Button variant="navy" size="lg" className="w-full" onClick={() => router.replace(firstAllowedHref(done.session.permissions))}>I have saved it — continue</Button>
          </div>
        ) : setup ? (
          <>
            {confirmCode.isError && <Notice tone="danger" title={errorMessage(confirmCode.error)} />}
            <TwoFactorEnrol
              setup={setup}
              intro="Scan this code with an authenticator app, then enter the 6-digit code it shows."
              submitLabel="Activate my account"
              pending={confirmCode.isPending}
              invalid={confirmCode.isError}
              onSubmit={(c) => confirmCode.mutate(c)}
            />
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canSubmit) accept.mutate();
            }}
            className="space-y-4"
            noValidate
          >
            {accept.isError && (
              <Notice tone="danger" title={linkGone ? "This link cannot be used" : errorMessage(accept.error)}>
                {linkGone ? "It may have expired (links last 24 hours) or been used already. Ask a Super Admin to re-invite you." : undefined}
              </Notice>
            )}
            <Field label="New password" htmlFor="inv-pw" required error={tooShort ? "Admin passwords have at least 12 characters" : undefined} hint="At least 12 characters, checked against a list of leaked passwords.">
              <PasswordInput id="inv-pw" autoComplete="new-password" placeholder="At least 12 characters" maxLength={ADMIN_PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Type it again" htmlFor="inv-pw2" required error={mismatch ? "The two passwords do not match" : undefined}>
              <PasswordInput id="inv-pw2" autoComplete="new-password" placeholder="Repeat the new password" maxLength={ADMIN_PASSWORD_MAX} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <Button type="submit" variant="navy" size="lg" className="w-full" loading={accept.isPending} disabled={!canSubmit}>Continue</Button>
          </form>
        )}
      </div>
    </main>
  );
}
