"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Button, ButtonLink, Field, Input, Notice } from "@/components/ui";
import { NewPasswordForm } from "./new-password-form";
import { CodeStep } from "./code-step";
import { BotChallenge, useBotChallenge } from "./bot-challenge";
import { authErrorText } from "./errors";
import { forgotSchema, type ForgotValues } from "@/schemas/auth.schema";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL } from "@/constants/auth";

type Stage = { kind: "EMAIL" } | { kind: "CODE"; email: string; challenge: CodeChallenge } | { kind: "PASSWORD"; email: string; ticket: string } | { kind: "DONE" };

/**
 * AL 3.7 / AL 4.4: Email -> "Send code" -> code screen (6 digits, 10 minutes, 5 tries, resend after 60 s) -> New password
 * + Confirm -> "Save". The same screens show whether or not the email has an account. The API ends every session on reset
 * and emails a confirmation, so the person signs in again. Both /forgot-password and /reset-password open this flow.
 */
export function ForgotForm() {
  const bot = useBotChallenge();
  const [stage, setStage] = useState<Stage>({ kind: "EMAIL" });
  // A signed-in person can ask for a code for their own account from Settings.
  const signedInEmail = useAuthStore((s) => s.user?.email) ?? "";
  const { register, handleSubmit, watch, formState } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), values: { email: signedInEmail } });
  const send = useMutation({
    mutationFn: (v: ForgotValues) => authService.requestPasswordReset(v.email, bot.consume()),
    onSuccess: (challenge, v) => setStage({ kind: "CODE", email: v.email, challenge }),
    onError: (err) => bot.handle(err),
  });
  const email = watch("email") ?? "";

  return (
    <div>
      {stage.kind !== "DONE" && (
        <Link href="/login" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
        </Link>
      )}
      <h1 className="mt-6 text-page-title">{stage.kind === "DONE" ? "Password saved" : stage.kind === "PASSWORD" ? "Choose a new password" : stage.kind === "CODE" ? "Enter your code" : "Forgot password?"}</h1>

      {stage.kind === "EMAIL" && (
        <form noValidate onSubmit={handleSubmit((v) => send.mutate(v))} className="mt-8 space-y-4">
          <p className="text-meta">Enter your email and we&apos;ll send you a 6-digit code.</p>
          {send.isError && !bot.required && <Notice tone="danger">{authErrorText(send.error)}</Notice>}
          <Field label="Email" htmlFor="f-email" error={formState.errors.email?.message} count={{ value: email.length, max: AL.EMAIL_MAX }}>
            <Input id="f-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!formState.errors.email} {...register("email")} />
          </Field>
          <BotChallenge challenge={bot} />
          <Button type="submit" size="lg" className="w-full" loading={send.isPending} disabled={bot.required && !bot.token}>
            Send code
          </Button>
        </form>
      )}

      {stage.kind === "CODE" && (
        <div className="mt-6 space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <MailCheck className="h-6 w-6" aria-hidden />
          </div>
          {/* AL 3.7 step 2: neutral, so nobody can test which emails are on NAAMPATA. */}
          <Notice tone="info">If that email has an account we sent a code.</Notice>
          <CodeStep
            challenge={stage.challenge}
            verify={async (code) => {
              const ticket = await authService.verifyResetCode(stage.challenge.challengeId, code);
              setStage({ kind: "PASSWORD", email: stage.email, ticket });
            }}
            resend={authService.resendCode}
            onChangeEmail={() => setStage({ kind: "EMAIL" })}
          />
        </div>
      )}

      {stage.kind === "PASSWORD" && (
        <NewPasswordForm
          className="mt-8"
          email={stage.email}
          submitLabel="Save"
          onSubmit={async (password) => {
            await authService.resetPassword(stage.ticket, password);
            setStage({ kind: "DONE" });
          }}
        />
      )}

      {stage.kind === "DONE" && (
        <div className="mt-6 space-y-4">
          <Notice tone="success" title="Your password was changed.">
            Sign in with your new password. Every device was signed out, and we emailed you a confirmation.
          </Notice>
          <ButtonLink href="/login" size="lg" className="w-full">
            Sign in
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
