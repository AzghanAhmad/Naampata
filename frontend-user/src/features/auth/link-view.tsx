"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { Button, Field, Notice, Skeleton } from "@/components/ui";
import { PasswordInput } from "./password-input";
import { CodeStep } from "./code-step";
import { FlowExpired } from "./flow-expired";
import { PROVIDER_LABEL } from "./provider-buttons";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { AL } from "@/constants/auth";

/**
 * AL 3.2 step 3 / AL 13: the Google/Apple email matches an existing account. The person enters that
 * account's password (if it has one) AND a code sent to the account email; only then is the provider
 * linked. A password alone never links, and nothing merges on email match alone. The existing
 * marketing-email choice is kept, so the box is not shown here.
 */
export function LinkView() {
  const go = useAuthStep();
  const { flow, hydrated } = useAuthFlow();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);

  if (!hydrated) return <Skeleton className="h-64 rounded-2xl" />;
  if (!flow || flow.kind !== "LINK") return <FlowExpired />;
  const { linkToken, provider, maskedEmail, hasPassword, returnTo } = flow;
  const name = PROVIDER_LABEL[provider];

  async function sendCode() {
    if (hasPassword && !password) return setError("Enter your password");
    setBusy(true);
    setError(undefined);
    try {
      setChallenge(await authService.linkProvider(linkToken, hasPassword ? password : undefined));
    } catch (e) {
      setError(authErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-50 text-navy-700">
        <Link2 className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">Link {name} to your account</h1>
      <p className="mt-2 text-meta">
        {maskedEmail} already has a NAAMPATA account. {hasPassword ? "Enter its password, then the code we email you." : "Enter the code we email you."}
      </p>
      {challenge ? (
        <CodeStep
          className="mt-6 text-center"
          challenge={challenge}
          verify={async (code) => go(await authService.verifyCode(challenge.challengeId, code), { returnTo })}
          resend={authService.resendCode}
        />
      ) : (
        <form
          noValidate
          className="mt-8 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
          {error && <Notice tone="danger">{error}</Notice>}
          {hasPassword && (
            <Field label="Password" htmlFor="lk-pw" count={{ value: password.length, max: AL.PASSWORD_MAX }}>
              <PasswordInput id="lk-pw" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Send code
          </Button>
        </form>
      )}
    </div>
  );
}
