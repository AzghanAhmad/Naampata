"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store";
import { useAuthFlowStore, type CodeFlowPurpose } from "./auth-flow.store";
import type { AuthStep } from "@/services/auth.service";

/** Sends the person to the screen for the step the API returned (AL 3.1–3.3, 3.8.1, 3.11). */
export function useAuthStep() {
  const router = useRouter();
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const { setFlow, clear } = useAuthFlowStore.getState();

  return function go(step: AuthStep, opts: { returnTo: string; purpose?: CodeFlowPurpose }) {
    const { returnTo } = opts;
    switch (step.kind) {
      case "SIGNED_IN":
        clear();
        qc.clear();
        setUser(step.user);
        router.replace(returnTo);
        router.refresh();
        return;
      case "CODE_REQUIRED":
        setFlow({ kind: "CODE", purpose: opts.purpose ?? "SIGN_IN", challenge: step.challenge, returnTo });
        router.push("/verify");
        return;
      case "PASSWORD_CHANGE_REQUIRED":
        setFlow({ kind: "FORCED_PASSWORD", token: step.token, returnTo });
        router.replace("/password-required");
        return;
      case "DELETION_PENDING":
        setFlow({ kind: "RECOVER", recoveryToken: step.recoveryToken, deletion: step.deletion, returnTo });
        router.replace("/recover");
        return;
      case "LINK_REQUIRED":
        setFlow({ kind: "LINK", linkToken: step.linkToken, provider: step.provider, maskedEmail: step.maskedEmail, hasPassword: step.hasPassword, returnTo });
        router.push("/link-account");
        return;
      case "CONSENT_REQUIRED":
        setFlow({ kind: "CONSENT", pendingToken: step.pendingToken, provider: step.provider, needsName: step.needsName, returnTo });
        router.push("/join/consent");
        return;
    }
  };
}

/** AL 3.1 step 7: the device's region setting, sent as a hint; the API falls back to the IP. */
export function regionHint() {
  try {
    const locale = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale);
    return locale.region ?? undefined;
  } catch {
    return undefined;
  }
}
