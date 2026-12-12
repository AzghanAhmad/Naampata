"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, CardHeader, Field, Modal, Notice, toast } from "@/components/ui";
import { PasswordInput } from "@/features/auth/password-input";
import { CodeStep } from "@/features/auth/code-step";
import { AppleMark, GoogleAddButton, GoogleMark, PROVIDER_LABEL } from "@/features/auth/provider-buttons";
import { authErrorText } from "@/features/auth/errors";
import { userService } from "@/services/user.service";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { env, useMocks } from "@/config/env";
import { AL, AL_TEXT } from "@/constants/auth";
import { hasPassword, type Provider, type User } from "@/types/user";

/**
 * AL 3.9A Sign-in methods: email and password, Google, Apple. Each linked Google/Apple row has Remove,
 * which needs the password and an email code (code only without a password). The last way to sign in
 * can never be removed: its Remove is greyed with "Add another way to sign in first." Removing writes a
 * History row and sends one security notification (API).
 */
export function SignInMethodsCard({ user }: { user: User }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const [removing, setRemoving] = useState<Provider | null>(null);
  const [linking, setLinking] = useState<Provider | null>(null);
  const count = user.signInMethods.length;

  async function link(provider: Provider) {
    // TODO(spec): AL 3.9A implies adding Google/Apple from Settings ("Add another way to sign in
    // first") but does not describe it; it uses the provider's own login like AL 3.2.
    if (!useMocks) {
      // NO BACKEND YET: the API has no Google/Apple sign-in to link.
      toast.info(`${PROVIDER_LABEL[provider]} sign-in isn't available yet.`);
      return;
    }
    setLinking(provider);
    try {
      patchUser(await userService.mockLinkMethod(provider));
      toast.success(`${PROVIDER_LABEL[provider]} sign-in was added to your account.`);
    } catch (e) {
      toast.error(authErrorText(e));
    } finally {
      setLinking(null);
    }
  }

  async function addGoogle(credential: string) {
    setLinking("GOOGLE");
    try {
      patchUser(await authService.linkGoogle(credential));
      toast.success("Google sign-in was added to your account.");
    } catch (e) {
      toast.error(authErrorText(e));
    } finally {
      setLinking(null);
    }
  }

  return (
    <Card>
      <CardHeader title="Sign-in methods" description="Every way you can sign in to this account." />
      <ul className="divide-y divide-line">
        <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <span className="text-sm font-medium">
            Email and password {hasPassword(user) && <Badge tone="success" className="ml-1">On</Badge>}
          </span>
          {!hasPassword(user) && (
            <Link href="/forgot-password?returnTo=/account/security" className="text-sm font-medium text-brand-600 hover:underline">
              Set a password
            </Link>
          )}
        </li>
        {(["GOOGLE", "APPLE"] as const).map((p) => {
          const on = user.signInMethods.includes(p);
          const last = on && count <= 1;
          return (
            <li key={p} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-2 text-sm font-medium">
                {p === "GOOGLE" ? <GoogleMark /> : <AppleMark />}
                {PROVIDER_LABEL[p]} {on && <Badge tone="success">Linked</Badge>}
              </span>
              {on ? (
                <div className="flex flex-col items-end gap-1">
                  <Button variant="ghost" size="sm" disabled={last} onClick={() => setRemoving(p)}>
                    Remove
                  </Button>
                  {last && <span className="text-caption">{AL_TEXT.addAnotherMethod}</span>}
                </div>
              ) : p === "GOOGLE" && !useMocks && env.googleClientId ? (
                <div className={linking === "GOOGLE" ? "pointer-events-none opacity-60" : ""}>
                  <GoogleAddButton onCredential={addGoogle} onError={(m) => toast.error(m)} />
                </div>
              ) : (
                <Button variant="outline" size="sm" loading={linking === p} onClick={() => link(p)}>
                  Add
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {removing && <RemoveMethodModal user={user} provider={removing} onClose={() => setRemoving(null)} />}
    </Card>
  );
}

function RemoveMethodModal({ user, provider, onClose }: { user: User; provider: Provider; onClose: () => void }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const withPassword = hasPassword(user);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const name = PROVIDER_LABEL[provider];

  async function start() {
    if (withPassword && !password) return setError("Enter your password");
    setBusy(true);
    setError(undefined);
    try {
      setChallenge(await userService.startRemoveMethod(provider, withPassword ? password : undefined));
    } catch (e) {
      setError(authErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Remove ${name} sign-in?`}
      description={challenge ? undefined : withPassword ? "Enter your password, then the code we email you." : "Enter the code we email you."}
      footer={
        !challenge && (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={start}>
              {withPassword ? "Continue" : "Send code"}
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
            patchUser(await userService.confirmRemoveMethod(provider, challenge.challengeId, code));
            toast.success(`${name} sign-in was removed from your account.`);
            onClose();
          }}
          resend={authService.resendCode}
        />
      ) : (
        <div className="space-y-4">
          {error && <Notice tone="danger">{error}</Notice>}
          {withPassword && (
            <Field label="Password" htmlFor="rm-pw" count={{ value: password.length, max: AL.PASSWORD_MAX }}>
              <PasswordInput id="rm-pw" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
        </div>
      )}
    </Modal>
  );
}
