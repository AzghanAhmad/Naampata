"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Button, ButtonLink, Field, Input, Notice } from "@/components/ui";
import { NewPasswordForm } from "./new-password-form";
import { BotChallenge, useBotChallenge } from "./bot-challenge";
import { authErrorText } from "./errors";
import { forgotSchema, type ForgotValues } from "@/schemas/auth.schema";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL } from "@/constants/auth";

type Stage = { kind: "EMAIL" } | { kind: "SENT"; email: string } | { kind: "DONE" };

/**
 * AL 3.7: Email -> "Send reset link" -> "check your email". The emailed link opens /reset-password?token=...,
 * which shows New password + Confirm -> "Save". The API ends every session on reset, so the person signs in again.
 * Used for both routes: with a `token` in the URL it is the reset step, without it the request step.
 */
export function ForgotForm() {
  const token = useSearchParams().get("token");
  const bot = useBotChallenge();
  const [stage, setStage] = useState<Stage>({ kind: "EMAIL" });
  // A signed-in person can request a link for their own account from Settings.
  const signedInEmail = useAuthStore((s) => s.user?.email) ?? "";
  const { register, handleSubmit, watch, formState } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), values: { email: signedInEmail } });
  const send = useMutation({
    mutationFn: (v: ForgotValues) => authService.requestPasswordReset(v.email, bot.consume()),
    onSuccess: (_, v) => setStage({ kind: "SENT", email: v.email }),
    onError: (err) => bot.handle(err),
  });
  const email = watch("email") ?? "";

  if (token) {
    return (
      <div>
        <h1 className="mt-6 text-page-title">{stage.kind === "DONE" ? "Password saved" : "Choose a new password"}</h1>
        {stage.kind === "DONE" ? (
          <div className="mt-6 space-y-4">
            <Notice tone="success" title="Your password was changed.">
              Sign in with your new password. Any other devices were signed out.
            </Notice>
            <ButtonLink href="/login" size="lg" className="w-full">
              Sign in
            </ButtonLink>
          </div>
        ) : (
          <NewPasswordForm
            className="mt-8"
            submitLabel="Save"
            onSubmit={async (password) => {
              await authService.resetPassword(token, password);
              setStage({ kind: "DONE" });
            }}
          />
        )}
        {stage.kind !== "DONE" && (
          <p className="mt-6 text-caption">
            Link not working?{" "}
            <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">
              Ask for a new one
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <Link href="/login" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
      </Link>
      <h1 className="mt-6 text-page-title">Forgot password?</h1>

      {stage.kind === "EMAIL" && (
        <form noValidate onSubmit={handleSubmit((v) => send.mutate(v))} className="mt-8 space-y-4">
          <p className="text-meta">Enter your email and we&apos;ll send you a link to choose a new password.</p>
          {send.isError && !bot.required && <Notice tone="danger">{authErrorText(send.error)}</Notice>}
          <Field label="Email" htmlFor="f-email" error={formState.errors.email?.message} count={{ value: email.length, max: AL.EMAIL_MAX }}>
            <Input id="f-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!formState.errors.email} {...register("email")} />
          </Field>
          <BotChallenge challenge={bot} />
          <Button type="submit" size="lg" className="w-full" loading={send.isPending} disabled={bot.required && !bot.token}>
            Send reset link
          </Button>
        </form>
      )}

      {stage.kind === "SENT" && (
        <div className="mt-6 space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <MailCheck className="h-6 w-6" aria-hidden />
          </div>
          {/* AL 3.7 step 2: neutral, so nobody can test which emails are on NAAMPATA. */}
          <Notice tone="info">If an account exists for that email, we&apos;ve sent a reset link.</Notice>
          <p className="text-meta">
            Check the inbox of <span className="font-medium text-ink">{stage.email}</span> (and spam). The link works for one hour.
          </p>
          <Button variant="ghost" size="sm" onClick={() => setStage({ kind: "EMAIL" })}>
            Use a different email
          </Button>
        </div>
      )}
    </div>
  );
}
