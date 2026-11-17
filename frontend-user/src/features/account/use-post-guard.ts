"use client";

import { toast } from "@/components/ui";
import { useCanPost } from "./use-can-post";
import { useSafetyAgreement } from "./safety-agreement";
import { LEGAL_BLOCKED_TAP } from "@/constants/policy";
import { AL_TEXT } from "@/constants/auth";

const BLOCKED_TEXT = {
  GUEST: "Sign in to do this.",
  UNVERIFIED: AL_TEXT.verifyToPost,
  SUSPENDED: "Your account is suspended, so posting is blocked.",
  LEGAL_READ_ONLY: LEGAL_BLOCKED_TAP,
} as const;

/**
 * One guard for every post, edit, chat send, review and photo pick: account state first (useCanPost),
 * then the Safety checks agreement (AL 3.13) when the step would send something to an outside check.
 * Pass `{ agreement: false }` for text-only chat, which never needs the agreement (AL 3.13.4).
 * Report, Block and Appeal must NOT use this: they stay open in read-only use (W33).
 */
export function usePostGuard() {
  const { canPost, reason } = useCanPost();
  const safety = useSafetyAgreement();
  return {
    canPost,
    guard(action: () => void, opts: { agreement?: boolean } = {}) {
      if (!canPost) {
        toast.info(BLOCKED_TEXT[reason ?? "GUEST"]);
        return;
      }
      if (opts.agreement === false) action();
      else safety.requireAgreement(action);
    },
  };
}
