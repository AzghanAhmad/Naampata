"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/stores/session.store";
import { firstAllowedHref } from "@/constants/nav";
import { ApiError, errorMessage } from "@/lib/api-client";
import type { AdminSession, LoginStep, PasswordStepResult, SignInResult, TwoFactorSetup } from "@/types/admin";
import { normalizeRecoveryCode } from "../schemas/login.schema";

export interface LoginFeedback {
  error: string | null;
  /** The API's own message when the account is locked (HTTP 423), including how long to wait. */
  lockedMessage: string | null;
}

const NO_FEEDBACK: LoginFeedback = { error: null, lockedMessage: null };

/**
 * Drives admin sign-in (AP 3.1, AP 8.7): password -> 2FA code, or password -> first-time setup (optionally a new password
 * first) -> first code, or password -> recovery code -> setup. Nothing secret is kept after sign-in: the password only
 * lives in this hook's state until the flow ends, the setup secret only in memory while its screen is open.
 */
export function useLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const setSession = useSessionStore((s) => s.setSession);
  const [step, setStep] = useState<LoginStep>("password");
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [setupToken, setSetupToken] = useState<string | null>(null);
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<LoginFeedback>(NO_FEEDBACK);
  /** A recovery code to show once (after a recovery login, or on the very first sign-in of the first Super Admin). */
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  /** True when two-step sign-in is off: the new-password step then signs in directly. */
  const [passwordOnly, setPasswordOnly] = useState(false);
  const [afterRecovery, setAfterRecovery] = useState<(() => void) | null>(null);

  const goHome = (session: AdminSession) => {
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : firstAllowedHref(session.permissions));
  };

  function fail(e: unknown) {
    // 423 = locked: the API's message says how long; every other failure shows its safe text.
    if (e instanceof ApiError && e.status === 423) setFeedback({ error: null, lockedMessage: e.message });
    else setFeedback({ error: errorMessage(e), lockedMessage: null });
  }

  async function run<T>(fn: () => Promise<T>, onOk: (r: T) => void | Promise<void>) {
    setPending(true);
    setFeedback(NO_FEEDBACK);
    try {
      await onOk(await fn());
    } catch (e) {
      fail(e);
    } finally {
      setPending(false);
    }
  }

  /** The account has no 2FA yet (or it was reset): ask for a new password first when it must change, else start enrolment. */
  async function beginSetup(result: Extract<PasswordStepResult, { next: "setup" }>) {
    setSetupToken(result.setupToken);
    if (result.mustResetPassword) {
      setStep("newPassword");
      return;
    }
    setSetup(await authService.startSetup(result.setupToken));
    setStep("setup");
  }

  async function route(result: PasswordStepResult): Promise<void> {
    if (result.next === "signedIn") {
      finish(result.result);
      return;
    }
    if (result.next === "newPassword") {
      setSetupToken(result.setupToken);
      setPasswordOnly(true);
      setStep("newPassword");
      return;
    }
    if (result.next === "code") {
      setChallengeToken(result.challengeToken);
      setStep("code");
      return;
    }
    // A recovery login returns a new recovery code: show it once, then continue with setup.
    if (result.recoveryCode) {
      setRecoveryCode(result.recoveryCode);
      setAfterRecovery(() => () => void run(() => beginSetup(result), () => undefined));
      return;
    }
    await beginSetup(result);
  }

  function finish(result: SignInResult) {
    setSession(result.session);
    setCredentials(null);
    setChallengeToken(null);
    setSetup(null);
    setSetupToken(null);
    if (result.recoveryCode) {
      setRecoveryCode(result.recoveryCode);
      setAfterRecovery(() => () => goHome(result.session));
      return;
    }
    goHome(result.session);
  }

  return {
    step,
    pending,
    feedback,
    setup,
    recoveryCode,
    email: credentials?.email ?? "",
    submitPassword: (email: string, password: string) =>
      run(
        () => authService.checkPassword(email, password),
        async (r) => {
          setCredentials({ email, password });
          await route(r);
        },
      ),
    submitCode: (code: string) => challengeToken && run(() => authService.verifyCode(challengeToken, code), finish),
    submitRecovery: (code: string) => credentials && run(() => authService.useRecoveryCode(credentials.email, credentials.password, normalizeRecoveryCode(code)), route),
    submitNewPassword: (password: string) =>
      setupToken &&
      (passwordOnly
        ? run(() => authService.resetPassword(setupToken, password), finish)
        : run(
        () => authService.startSetup(setupToken, password),
        (s) => {
          setSetup(s);
          setSetupToken(s.setupToken);
          setStep("setup");
        },
      )),
    submitSetupCode: (code: string) => setup && run(() => authService.confirmSetup(setup.setupToken, code), finish),
    goTo: (s: LoginStep) => {
      setFeedback(NO_FEEDBACK);
      setStep(s);
    },
    /** Back to the first step: everything held for the sign-in is dropped. */
    restart: () => {
      setFeedback(NO_FEEDBACK);
      setCredentials(null);
      setChallengeToken(null);
      setSetupToken(null);
      setSetup(null);
      setStep("password");
    },
    continueAfterRecoveryCode: () => {
      setRecoveryCode(null);
      afterRecovery?.();
      setAfterRecovery(null);
    },
  };
}
