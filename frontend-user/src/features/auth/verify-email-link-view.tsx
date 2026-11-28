"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button, ButtonLink, Notice, Skeleton } from "@/components/ui";
import { authErrorText } from "./errors";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Landing page of the verification email (`/verify-email?token=...`). It works from any browser: the token
 * alone proves the mailbox. When this browser is signed in, the account is refreshed so the banner goes away.
 */
export function VerifyEmailLinkView() {
  const token = useSearchParams().get("token") ?? "";
  const setUser = useAuthStore((s) => s.setUser);
  const user = useAuthStore((s) => s.user);
  const started = useRef(false);
  const verify = useMutation({
    mutationFn: async (t: string) => {
      await authService.verifyEmailToken(t);
      return authService.me();
    },
    onSuccess: (me) => {
      if (me) setUser(me);
    },
  });

  useEffect(() => {
    if (started.current || !token) return;
    started.current = true;
    verify.mutate(token);
  }, [token, verify]);

  if (!token) {
    return (
      <Notice tone="danger" title="This link is incomplete">
        Open the verification link from your email again, or{" "}
        <Link href={user ? "/account/profile" : "/login"} className="font-medium underline">
          {user ? "ask for a new one in your profile" : "sign in to ask for a new one"}
        </Link>
        .
      </Notice>
    );
  }
  if (verify.isError) {
    return (
      <div>
        <Notice tone="danger" title="We couldn't verify your email">
          {authErrorText(verify.error)}
        </Notice>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <ButtonLink href={user ? "/account/profile" : "/login"} variant="outline" className="flex-1">
            {user ? "Get a new link" : "Sign in to get a new link"}
          </ButtonLink>
          <Button variant="ghost" className="flex-1" onClick={() => verify.mutate(token)}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (!verify.isSuccess) return <Skeleton className="h-40 rounded-2xl" />;
  return (
    <div className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-success">
        <CheckCircle2 className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">Email verified</h1>
      <p className="mt-2 text-meta">Your account is verified. You can now post.</p>
      <ButtonLink href={user ? "/account" : "/login"} size="lg" className="mt-6 w-full">
        {user ? "Go to my account" : "Sign in"}
      </ButtonLink>
    </div>
  );
}
