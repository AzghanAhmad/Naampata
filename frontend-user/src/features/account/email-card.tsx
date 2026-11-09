"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input, Modal, Notice, toast } from "@/components/ui";
import { PasswordInput } from "@/features/auth/password-input";
import { CodeStep } from "@/features/auth/code-step";
import { PROVIDER_LABEL } from "@/features/auth/provider-buttons";
import { authErrorText } from "@/features/auth/errors";
import { maskEmail } from "@/features/auth/mask";
import { emailField } from "@/schemas/auth.schema";
import { userService, type Reauth } from "@/services/user.service";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { useMocks } from "@/config/env";
import { AL } from "@/constants/auth";
import { hasPassword, type Provider, type User } from "@/types/user";

/**
 * AL 3.9 change email: the current password (or, with no password, a fresh Google/Apple sign-in),
 * then the new email, then a code sent to the NEW email. The old email keeps working until the code
 * is entered; the old address is then warned and gets a one-time Undo for 7 days. The marketing
 * choice follows the new address. Google/Apple-only accounts may change the email but never remove it.
 */
export function EmailCard({ user }: { user: User }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const withPassword = hasPassword(user);
  const providers = user.signInMethods.filter((m): m is Provider => m === "GOOGLE" || m === "APPLE");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);

  function close() {
    setOpen(false);
    setChallenge(null);
    setEmail("");
    setPassword("");
    setEmailError(undefined);
    setError(undefined);
  }

  async function request(reauth: Reauth) {
    const parsed = emailField.safeParse(email);
    if (!parsed.success) return setEmailError(parsed.error.issues[0].message);
    setEmailError(undefined);
    setError(undefined);
    setBusy(true);
    try {
      setChallenge(await userService.requestEmailChange(parsed.data, reauth));
    } catch (e) {
      setError(authErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  function reauthWith(provider: Provider) {
    // Production: the provider round trip returns here with a re-auth ticket the API checks.
    if (!useMocks) {
      window.location.href = authService.providerSignInUrl(provider, "/account/profile#email", "reauth");
      return;
    }
    void request({ provider });
  }

  return (
    <Card>
      <div id="email" className="scroll-mt-24" />
      <CardHeader
        title="Email"
        description="Your login. Account codes and security messages go here."
        action={
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            Change
          </Button>
        }
      />
      <CardBody className="text-sm">{maskEmail(user.email)}</CardBody>
      <Modal
        open={open}
        onClose={close}
        title={challenge ? "Enter the code" : "Change your email"}
        description={challenge ? undefined : "We'll send a code to the new address. Your current email keeps working until you enter it."}
        footer={
          !challenge &&
          withPassword && (
            <>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button loading={busy} onClick={() => (password ? request({ password }) : setError("Enter your current password"))}>
                Send code
              </Button>
            </>
          )
        }
      >
        {challenge ? (
          <CodeStep
            className="text-center"
            challenge={challenge}
            verify={async (code) => {
              const p = await userService.confirmEmailChange(challenge.challengeId, code);
              patchUser(p);
              toast.success("Email changed", "Other devices were signed out. Your old address can undo this for 7 days.");
              close();
            }}
            resend={authService.resendCode}
            onChangeEmail={() => setChallenge(null)}
          />
        ) : (
          <div className="space-y-4">
            {error && <Notice tone="danger">{error}</Notice>}
            {withPassword && (
              <Field label="Current password" htmlFor="ne-pw" count={{ value: password.length, max: AL.PASSWORD_MAX }}>
                <PasswordInput id="ne-pw" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            )}
            <Field label="New email" htmlFor="ne-email" error={emailError} count={{ value: email.length, max: AL.EMAIL_MAX }}>
              <Input id="ne-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!emailError} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {!withPassword && (
              <div className="space-y-2">
                <p className="text-caption">Your account has no password, so confirm it&apos;s you by signing in again.</p>
                {providers.map((p) => (
                  <Button key={p} variant="outline" className="w-full" loading={busy} onClick={() => reauthWith(p)}>
                    Continue with {PROVIDER_LABEL[p]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </Card>
  );
}
