"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { CodeInput } from "./code-input";
import { authErrorText } from "./errors";
import { AL, AL_TEXT } from "@/constants/auth";
import type { CodeChallenge } from "@/services/auth.service";

/**
 * The AL 4.2 code screen body, reused by every email-code flow: join, sign-in, verify, provider
 * link, forgot password, change email, remove a sign-in method, Undo, public deletion.
 */
export function CodeStep({
  challenge,
  verify,
  resend,
  onChangeEmail,
  className,
}: {
  challenge: CodeChallenge;
  /** Resolves when the code is accepted; rejects with the API error otherwise. */
  verify: (code: string) => Promise<unknown>;
  resend: (challengeId: string) => Promise<CodeChallenge>;
  onChangeEmail?: () => void;
  className?: string;
}) {
  const [state, setState] = useState(challenge);
  const [error, setError] = useState<string>();
  const [errorKey, setErrorKey] = useState(0);
  const [busy, setBusy] = useState(false);

  async function submit(code: string) {
    setBusy(true);
    setError(undefined);
    try {
      await verify(code);
    } catch (e) {
      setError(authErrorText(e));
      setErrorKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function doResend() {
    try {
      const prev = state;
      const next = await resend(state.challengeId);
      setState({ ...next, maskedEmail: next.maskedEmail || prev.maskedEmail });
      setError(undefined);
    } catch (e) {
      setError(authErrorText(e));
      setErrorKey((k) => k + 1);
      throw e;
    }
  }

  return (
    <div className={className}>
      <p className="text-meta" aria-live="polite">
        {AL_TEXT.codeSentTo(state.maskedEmail)}
      </p>
      {state.delivery === "DELAYED" && (
        <Notice tone="warning" className="mt-4">
          {AL_TEXT.codeDelayed}
        </Notice>
      )}
      <CodeInput
        className="mt-6"
        loading={busy}
        error={error}
        errorKey={errorKey}
        onComplete={submit}
        onResend={doResend}
        extraActions={
          onChangeEmail && (
            <Button variant="ghost" size="sm" onClick={onChangeEmail}>
              {AL_TEXT.changeEmail}
            </Button>
          )
        }
      />
      {state.sends >= AL.SENDS_BEFORE_SPAM_HINT && (
        <p className="mt-4 text-center text-caption" role="status">
          {AL_TEXT.spamHint}
        </p>
      )}
    </div>
  );
}
