"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button, Field, Input, Notice, PasswordInput } from "@/components/ui";
import { OtpInput } from "@/components/forms/otp-input";
import { newPasswordSchema, passwordStepSchema, recoverySchema, type NewPasswordForm, type PasswordStepForm, type RecoveryForm } from "../schemas/login.schema";
import { useLogin, type LoginFeedback } from "../hooks/use-login";
import { TwoFactorEnrol } from "./two-factor-setup";

function FeedbackNotice({ feedback }: { feedback: LoginFeedback }) {
  if (feedback.lockedMessage) {
    return (
      <Notice tone="danger" title="Account locked">
        {feedback.lockedMessage} A Super Admin has been alerted.
      </Notice>
    );
  }
  if (!feedback.error) return null;
  return <Notice tone="danger" title={feedback.error} />;
}

function PasswordStep({ onSubmit, pending, locked }: { onSubmit: (v: PasswordStepForm) => void; pending: boolean; locked: boolean }) {
  const { register, handleSubmit, formState } = useForm<PasswordStepForm>({ resolver: zodResolver(passwordStepSchema) });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Work email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" placeholder="you@company.com" leftIcon={<Mail className="h-4 w-4" />} invalid={!!formState.errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
        <PasswordInput id="password" autoComplete="current-password" placeholder="Enter your password" leftIcon={<Lock className="h-4 w-4" />} invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <Button type="submit" variant="navy" size="lg" className="w-full" loading={pending} disabled={locked}>
        Continue
      </Button>
    </form>
  );
}

function CodeStep({ onSubmit, pending, locked, invalid }: { onSubmit: (code: string) => void; pending: boolean; locked: boolean; invalid: boolean }) {
  const [code, setCode] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) onSubmit(code);
      }}
      className="space-y-5"
    >
      <p className="text-meta">Enter the 6-digit code from your authenticator app.</p>
      <OtpInput value={code} onChange={setCode} onComplete={onSubmit} invalid={invalid} disabled={pending || locked} />
      <Button type="submit" variant="navy" size="lg" className="w-full" loading={pending} disabled={code.length !== 6 || locked}>
        Sign in
      </Button>
    </form>
  );
}

function NewPasswordStep({ onSubmit, pending }: { onSubmit: (password: string) => void; pending: boolean }) {
  const { register, handleSubmit, formState } = useForm<NewPasswordForm>({ resolver: zodResolver(newPasswordSchema) });
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v.password))} className="space-y-4" noValidate>
      <Notice tone="info">You must choose a new password before you continue.</Notice>
      <Field label="New password" htmlFor="new-password" error={formState.errors.password?.message} hint="At least 12 characters, checked against a list of leaked passwords.">
        <PasswordInput id="new-password" autoComplete="new-password" maxLength={64} placeholder="At least 12 characters" leftIcon={<Lock className="h-4 w-4" />} invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <Field label="Type it again" htmlFor="new-password-confirm" error={formState.errors.confirm?.message}>
        <PasswordInput id="new-password-confirm" autoComplete="new-password" maxLength={64} placeholder="Repeat the new password" leftIcon={<Lock className="h-4 w-4" />} invalid={!!formState.errors.confirm} {...register("confirm")} />
      </Field>
      <Button type="submit" variant="navy" size="lg" className="w-full" loading={pending}>
        Continue
      </Button>
    </form>
  );
}

function RecoveryStep({ onSubmit, pending, locked }: { onSubmit: (code: string) => void; pending: boolean; locked: boolean }) {
  const { register, handleSubmit, formState } = useForm<RecoveryForm>({ resolver: zodResolver(recoverySchema) });
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v.code))} className="space-y-4" noValidate>
      <Notice tone="info">
        Only the first Super Admin account has a recovery code. It works once; you will set up 2FA again and get a new code. Every Super Admin is alerted.
      </Notice>
      <Field label="Recovery code" htmlFor="recovery" error={formState.errors.code?.message} hint="20 characters, for example XXXXX-XXXXX-XXXXX-XXXXX">
        <Input id="recovery" autoComplete="off" className="font-mono uppercase" leftIcon={<KeyRound className="h-4 w-4" />} invalid={!!formState.errors.code} {...register("code")} />
      </Field>
      <Button type="submit" variant="navy" size="lg" className="w-full" loading={pending} disabled={locked}>
        Sign in with recovery code
      </Button>
    </form>
  );
}

function EndedNotice() {
  const ended = useSearchParams().get("ended");
  if (ended !== "idle" && ended !== "max") return null;
  return (
    <Notice tone="info" title={ended === "idle" ? "Signed out after 30 minutes idle" : "Signed out after 12 hours"}>
      Your session ended and nothing unconfirmed was saved. Sign in again to continue.
    </Notice>
  );
}

const TITLES = {
  password: "Sign in",
  code: "Two-step check",
  recovery: "Lost your authenticator?",
  newPassword: "Choose a new password",
  setup: "Set up your authenticator",
} as const;

export function LoginPanel() {
  const login = useLogin();
  const locked = Boolean(login.feedback.lockedMessage);

  if (login.recoveryCode) {
    return (
      <div className="space-y-5">
        <Notice tone="warning" title="Save your recovery code now">
          This code is shown once. Keep it offline. It is the only way back in if you lose your authenticator.
        </Notice>
        <p className="rounded-xl border border-dashed border-navy-600 bg-navy-50 p-4 text-center font-mono text-lg font-semibold tracking-widest text-navy-900 select-all">
          {login.recoveryCode}
        </p>
        <Button variant="navy" size="lg" className="w-full" onClick={login.continueAfterRecoveryCode}>
          I have saved it — continue
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-section-title">{TITLES[login.step]}</h1>
        {login.step !== "password" && login.email && <p className="mt-1 text-meta">{login.email}</p>}
      </div>
      {login.step === "password" && <EndedNotice />}
      <FeedbackNotice feedback={login.feedback} />
      {login.step === "password" && <PasswordStep pending={login.pending} locked={locked} onSubmit={(v) => login.submitPassword(v.email, v.password)} />}
      {login.step === "code" && <CodeStep pending={login.pending} locked={locked} invalid={Boolean(login.feedback.error)} onSubmit={(c) => login.submitCode(c)} />}
      {login.step === "newPassword" && <NewPasswordStep pending={login.pending} onSubmit={(p) => login.submitNewPassword(p)} />}
      {login.step === "setup" && login.setup && (
        <TwoFactorEnrol
          setup={login.setup}
          intro="Scan this code with an authenticator app, then enter the 6-digit code it shows."
          submitLabel="Finish and sign in"
          pending={login.pending}
          locked={locked}
          invalid={Boolean(login.feedback.error)}
          onSubmit={(c) => login.submitSetupCode(c)}
        />
      )}
      {login.step === "recovery" && <RecoveryStep pending={login.pending} locked={locked} onSubmit={(c) => login.submitRecovery(c)} />}
      {login.step !== "password" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
          <button type="button" onClick={login.restart} className="inline-flex items-center gap-1 font-medium text-muted hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </button>
          {login.step === "code" && (
            <button type="button" onClick={() => login.goTo("recovery")} className="font-medium text-brand-700 hover:text-brand-600">
              Lost your authenticator?
            </button>
          )}
          {login.step === "recovery" && (
            <button type="button" onClick={() => login.goTo("code")} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-600">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Use a 6-digit code
            </button>
          )}
        </div>
      )}
    </div>
  );
}
