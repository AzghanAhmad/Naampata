"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { CodeStep } from "./code-step";
import { NewPasswordForm } from "./new-password-form";
import { BotChallenge, useBotChallenge } from "./bot-challenge";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
import { forgotSchema, type ForgotValues } from "@/schemas/auth.schema";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL, AL_TEXT } from "@/constants/auth";
import { safeReturnTo } from "./return-to";

type Stage = { kind: "EMAIL" } | { kind: "CODE"; email: string; challenge: CodeChallenge } | { kind: "PASSWORD"; email: string; resetToken: string };

/**
 * AL 3.7 / AL 4.4: Email → "Send code" → code screen → New password + Confirm → "Save".
 * Saving creates a fresh session and ends every other one, so the person lands signed in.
 */
export function ForgotForm() {
  const returnTo = safeReturnTo(useSearchParams().get("returnTo"));
  const go = useAuthStep();
  const bot = useBotChallenge();
  const [stage, setStage] = useState<Stage>({ kind: "EMAIL" });
  // A signed-in Google/Apple-only account sets its first password here (AL 3.8, AL 13).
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
      <Link href="/login" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
      </Link>
      <h1 className="mt-6 text-page-title">{stage.kind === "PASSWORD" ? "Choose a new password" : "Forgot password?"}</h1>

      {stage.kind === "EMAIL" && (
        <form noValidate onSubmit={handleSubmit((v) => send.mutate(v))} className="mt-8 space-y-4">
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
        <div className="mt-6">
          {/* AL 3.7 step 2: neutral, so nobody can test which emails are on NAAMPATA. */}
          <Notice tone="info">{AL_TEXT.resetNeutral}</Notice>
          <CodeStep
            className="mt-6 text-center"
            challenge={stage.challenge}
            verify={async (code) => {
              const { resetToken } = await authService.verifyResetCode(stage.challenge.challengeId, code);
              setStage({ kind: "PASSWORD", email: stage.email, resetToken });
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
          onSubmit={async (password) => go(await authService.resetPassword(stage.resetToken, password), { returnTo })}
        />
      )}
    </div>
  );
}
