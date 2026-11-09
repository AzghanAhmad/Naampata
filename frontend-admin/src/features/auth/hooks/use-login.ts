"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/stores/session.store";
import { setMockSessionCookie } from "@/lib/session-cookie";
import { firstAllowedHref } from "@/constants/nav";
import { errorMessage } from "@/lib/api-client";
import type { LoginResult, LoginStep } from "@/types/admin";

export interface LoginFeedback {
  error: string | null;
  attemptsLeft: number | null;
  lockedUntil: string | null;
}

/** Drives the three login steps: password → code, or password → recovery code (AP 3.1, AP 8.7). */
export function useLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const setSession = useSessionStore((s) => s.setSession);
  const [step, setStep] = useState<LoginStep>("password");
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<LoginFeedback>({ error: null, attemptsLeft: null, lockedUntil: null });
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);

  function finish(result: LoginResult) {
    if (!result.session) return;
    setMockSessionCookie(result.session.adminId);
    setSession(result.session);
    if (result.newRecoveryCode) {
      setNewRecoveryCode(result.newRecoveryCode);
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") ? next : firstAllowedHref(result.session.permissions));
  }

  function handle(result: LoginResult, onOk: () => void) {
    if (result.status === "locked") setFeedback({ error: null, attemptsLeft: null, lockedUntil: result.lockedUntil ?? null });
    else if (result.status === "paused") setFeedback({ error: "New admin logins are paused while an incident is handled. Try again later.", attemptsLeft: null, lockedUntil: null });
    else if (result.status === "invalid")
      setFeedback({ error: step === "password" ? "Email or password is wrong." : step === "code" ? "That code is wrong or expired." : "Email, password or recovery code is wrong.", attemptsLeft: result.attemptsLeft ?? null, lockedUntil: null });
    else {
      setFeedback({ error: null, attemptsLeft: null, lockedUntil: null });
      onOk();
    }
  }

  async function run(fn: () => Promise<LoginResult>, onOk: (r: LoginResult) => void) {
    setPending(true);
    try {
      const r = await fn();
      handle(r, () => onOk(r));
    } catch (e) {
      setFeedback({ error: errorMessage(e), attemptsLeft: null, lockedUntil: null });
    } finally {
      setPending(false);
    }
  }

  return {
    step,
    pending,
    feedback,
    newRecoveryCode,
    email: credentials?.email ?? "",
    submitPassword: (email: string, password: string, mode: "code" | "recovery") =>
      run(
        () => authService.checkPassword(email, password),
        (r) => {
          setCredentials({ email, password });
          setStep(r.status === "need_setup" ? "setup" : mode);
        },
      ),
    submitCode: (code: string) => credentials && run(() => authService.verifyCode(credentials.email, credentials.password, code), finish),
    submitRecovery: (code: string) =>
      credentials &&
      run(
        () => authService.useRecoveryCode(credentials.email, credentials.password, code),
        (r) => {
          // AP 8.7: show the new code once, then force new 2FA setup.
          if (r.newRecoveryCode) setNewRecoveryCode(r.newRecoveryCode);
          else setStep("setup");
        },
      ),
    submitSetup: (code: string) => credentials && run(() => authService.setupTwoFactor(credentials.email, credentials.password, code), finish),
    goTo: (s: LoginStep) => {
      setFeedback({ error: null, attemptsLeft: null, lockedUntil: null });
      setStep(s);
    },
    continueAfterRecovery: () => {
      setNewRecoveryCode(null);
      setStep("setup");
    },
  };
}
