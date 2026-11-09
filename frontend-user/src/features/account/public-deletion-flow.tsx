"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, ConfirmDialog, Field, Input, Notice } from "@/components/ui";
import { CodeStep } from "@/features/auth/code-step";
import { BotChallenge, useBotChallenge } from "@/features/auth/bot-challenge";
import { authErrorText } from "@/features/auth/errors";
import { emailField } from "@/schemas/auth.schema";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { AL, AL_TEXT } from "@/constants/auth";
import { formatDate } from "@/lib/format";

type Stage = { kind: "EMAIL" } | { kind: "CODE"; challenge: CodeChallenge } | { kind: "CONFIRM"; challenge: CodeChallenge; code: string } | { kind: "DONE"; recoverUntil: string | null };

/**
 * Rulebook 11.10.3: the public page proves who the person is before anything happens — the account
 * email, then a one-time code sent to it. A wrong or unknown address gets the same neutral answer,
 * and attempts count against the AL 6.1 Sign-in counter and per-IP limit.
 */
export function PublicDeletionFlow() {
  const bot = useBotChallenge();
  const [stage, setStage] = useState<Stage>({ kind: "EMAIL" });
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function send() {
    const parsed = emailField.safeParse(email);
    if (!parsed.success) return setEmailError(parsed.error.issues[0].message);
    setEmailError(undefined);
    setError(undefined);
    setBusy(true);
    try {
      setStage({ kind: "CODE", challenge: await authService.publicDeletionStart(parsed.data, bot.consume()) });
    } catch (e) {
      if (!bot.handle(e)) setError(authErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (stage.kind === "DONE") {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-5">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
        <p>
          Your account is scheduled for deletion and has been signed out everywhere.
          {stage.recoverUntil && ` To keep it, sign in before ${formatDate(stage.recoverUntil)}.`}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      {stage.kind === "EMAIL" && (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {error && <Notice tone="danger">{error}</Notice>}
          <Field label="Your account email" htmlFor="pd-email" error={emailError} count={{ value: email.length, max: AL.EMAIL_MAX }}>
            <Input id="pd-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!emailError} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <BotChallenge challenge={bot} />
          <Button type="submit" loading={busy} disabled={bot.required && !bot.token}>
            Send code
          </Button>
        </form>
      )}
      {stage.kind !== "EMAIL" && (
        <>
          {/* Same neutral line whether or not the address has an account (Rulebook 11.10.3). */}
          <Notice tone="info">{AL_TEXT.resetNeutral}</Notice>
          <CodeStep
            className="mt-5 text-center"
            challenge={stage.challenge}
            // The code is checked when the person confirms, so a mistyped code shows on this screen.
            verify={async (code) => setStage({ kind: "CONFIRM", challenge: stage.challenge, code })}
            resend={authService.resendCode}
            onChangeEmail={() => setStage({ kind: "EMAIL" })}
          />
        </>
      )}
      <ConfirmDialog
        open={stage.kind === "CONFIRM"}
        onClose={() => stage.kind === "CONFIRM" && setStage({ kind: "CODE", challenge: stage.challenge })}
        onConfirm={async () => {
          if (stage.kind !== "CONFIRM") return;
          setBusy(true);
          try {
            const { deletion } = await authService.publicDeletionConfirm(stage.challenge.challengeId, stage.code);
            setStage({ kind: "DONE", recoverUntil: deletion.recoverUntil });
          } catch (e) {
            setError(authErrorText(e));
            setStage({ kind: "CODE", challenge: stage.challenge });
          } finally {
            setBusy(false);
          }
        }}
        loading={busy}
        tone="danger"
        title="Delete this account?"
        description={`It is signed out everywhere and hidden at once. Signing in within ${AL.DELETION_RECOVERY_DAYS} days recovers it.`}
        confirmLabel="Delete account"
      />
      {error && stage.kind === "CODE" && <Notice tone="danger" className="mt-4">{error}</Notice>}
    </div>
  );
}
