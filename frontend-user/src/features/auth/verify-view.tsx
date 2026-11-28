"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { Button, Notice, Skeleton } from "@/components/ui";
import { CodeStep } from "./code-step";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL_TEXT } from "@/constants/auth";

/** AL 4.2 code screen for join, sign-in, verifying an Unverified account, and linking Google/Apple. */
export function VerifyView() {
  const router = useRouter();
  const go = useAuthStep();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { flow, setFlow, hydrated } = useAuthFlow();

  // AL 3.1 step 6: an Unverified account can ask for a new verification link at any time.
  const start = useMutation({ mutationFn: () => authService.resendVerification() });

  if (!hydrated) return <Skeleton className="h-64 rounded-2xl" />;

  if (!flow || flow.kind !== "CODE") {
    if (user && !user.emailVerified) {
      return (
        <div className="text-center">
          <Header title="Verify your email" />
          <p className="mt-2 text-meta">We&apos;ll email you a link to finish verifying your account.</p>
          {start.isError && <Notice tone="danger" className="mt-4">{authErrorText(start.error)}</Notice>}
          {start.isSuccess && <Notice tone="success" className="mt-4">Verification email sent. Check your inbox and spam.</Notice>}
          <Button className="mt-6" loading={start.isPending} onClick={() => start.mutate()}>
            {start.isSuccess ? "Send again" : "Send link"}
          </Button>
        </div>
      );
    }
    return (
      <Notice tone="info" title={AL_TEXT.pleaseSignIn}>
        <Link href="/login" className="font-medium underline">
          Sign in
        </Link>{" "}
        or{" "}
        <Link href="/register" className="font-medium underline">
          join
        </Link>{" "}
        to get a new code.
      </Notice>
    );
  }

  const { purpose, challenge, returnTo } = flow;

  async function changeEmail() {
    if (purpose === "JOIN") {
      // TODO(spec): AL 4.2 names "Change email" but not what happens to the Unverified account
      // already created with the mistyped address. The web app signs out of it and refills Join.
      await authService.signOut();
      setUser(null);
      setFlow(null);
      router.push(`/register?returnTo=${encodeURIComponent(returnTo)}`);
    } else if (purpose === "VERIFY_EMAIL") {
      setFlow(null);
      router.push("/account/profile#email");
    } else {
      setFlow(null);
      router.push(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }

  return (
    <div className="text-center">
      <Header title="Enter your code" />
      <CodeStep
        className="mt-2"
        challenge={challenge}
        verify={async (code) => go(await authService.verifyCode(challenge.challengeId, code), { returnTo })}
        resend={authService.resendCode}
        onChangeEmail={changeEmail}
      />
    </div>
  );
}

function Header({ title }: { title: string }) {
  return (
    <>
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <MailCheck className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">{title}</h1>
    </>
  );
}
