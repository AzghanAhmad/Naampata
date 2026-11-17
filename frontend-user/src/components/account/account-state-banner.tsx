"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, MailWarning, ShieldAlert } from "lucide-react";
import { Button, toast } from "@/components/ui";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { useAuthFlowStore } from "@/features/auth/auth-flow.store";
import { authErrorText } from "@/features/auth/errors";
import { AL_TEXT } from "@/constants/auth";
import { formatDate } from "@/lib/format";
import { DECIDED_BY_LABEL, POLICY } from "@/constants/policy";

/**
 * Owner-only account state banners (AL 5.1 "Visible to: Owner"). Never a badge and never shown to
 * anyone else (Rulebook 10.3.1). Rendered once in the site header.
 */
export function AccountStateBanner() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const start = useMutation({
    mutationFn: authService.startEmailVerification,
    onSuccess: (challenge) => {
      useAuthFlowStore.getState().setFlow({ kind: "CODE", purpose: "VERIFY_EMAIL", challenge, returnTo: "/account" });
      router.push("/verify");
    },
    onError: (e) => toast.error(authErrorText(e)),
  });
  if (!user) return null;

  if (user.state === "UNVERIFIED" || !user.emailVerified) {
    // AL 5.1 / AL 3.1 step 6: read-only until the 6-digit code is entered.
    return (
      <Bar tone="warning" icon={<MailWarning className="h-4 w-4" aria-hidden />}>
        <span className="font-semibold">{AL_TEXT.verifyToPost}</span>
        <Button size="sm" variant="outline" className="h-7" loading={start.isPending} onClick={() => start.mutate()}>
          Enter code
        </Button>
      </Bar>
    );
  }

  if (user.state === "RESTRICTED" || user.state === "SUSPENDED") {
    // TODO(spec): AL 5.1 makes this state visible to the owner but gives no banner wording; the
    // moderation notice itself comes from Rulebook 3 / 10.4.
    // L12: the duration is no longer printed in the legal pages, so the notice shows it (RESTRICTION_DAYS / SUSPENSION_DAYS).
    const days = user.state === "RESTRICTED" ? POLICY.RESTRICTION_DAYS : POLICY.SUSPENSION_DAYS;
    const ends = user.restrictionEndsAt ? ` until ${formatDate(user.restrictionEndsAt)}` : ` for ${days} days`;
    return (
      <Bar tone="danger" icon={<ShieldAlert className="h-4 w-4" aria-hidden />}>
        <span>
          {user.state === "RESTRICTED" ? `Your account is restricted${ends}: posting is limited.` : `Your account is suspended${ends}: posting is blocked.`}{" "}
          <Link href="/account/history" className="font-medium underline">
            See History
          </Link>
          {user.decidedBy && <span className="ml-2 opacity-80">· {DECIDED_BY_LABEL[user.decidedBy]}</span>}
        </span>
      </Bar>
    );
  }

  if (user.emailUndeliverable) {
    // AL 13 "Apple relay email bounces": the account stays Verified; the banner asks for a normal email.
    // TODO(spec): banner wording not given.
    return (
      <Bar tone="warning" icon={<AlertTriangle className="h-4 w-4" aria-hidden />}>
        <span>
          We can&apos;t deliver email to your address.{" "}
          <Link href="/account/profile#email" className="font-medium underline">
            Add a normal email
          </Link>
        </span>
      </Bar>
    );
  }
  return null;
}

function Bar({ tone, icon, children }: { tone: "warning" | "danger"; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role="status" className={tone === "warning" ? "border-t border-amber-200 bg-amber-50 text-amber-900" : "border-t border-red-200 bg-red-50 text-red-900"}>
      <div className="container-page flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
        {icon}
        {children}
      </div>
    </div>
  );
}
