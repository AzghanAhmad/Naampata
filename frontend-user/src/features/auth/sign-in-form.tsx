"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button, Field, Input, Notice } from "@/components/ui";
import { PasswordInput } from "./password-input";
import { ProviderButtons, Divider } from "./provider-buttons";
import { DemoAccounts } from "./demo-accounts";
import { BotChallenge, useBotChallenge } from "./bot-challenge";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep } from "./use-auth-step";
import { authErrorText, errorCode } from "./errors";
import { signInSchema, type SignInValues } from "@/schemas/auth.schema";
import { authService } from "@/services/auth.service";
import { AL, AL_TEXT } from "@/constants/auth";
import { safeReturnTo } from "./return-to";

/** AL 4.3: Email · Password · "Sign in" · "Forgot password?" · Google / Apple · "New here? Join". */
export function SignInForm() {
  const sp = useSearchParams();
  const returnTo = safeReturnTo(sp.get("returnTo"));
  // AL 5.2: a dead token just shows the Sign-in screen with "Please sign in". No other explanation.
  const sessionEnded = sp.get("reason") === "session";
  const go = useAuthStep();
  const bot = useBotChallenge();
  const { signInEmail, setSignInEmail, hydrated } = useAuthFlow();
  const { register, handleSubmit, watch, setValue, formState } = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });

  useEffect(() => {
    if (hydrated && signInEmail) setValue("email", signInEmail);
  }, [hydrated, signInEmail, setValue]);

  const signIn = useMutation({
    mutationFn: (v: SignInValues) => authService.signIn(v.email, v.password, bot.consume()),
    onSuccess: (step, v) => {
      setSignInEmail(v.email);
      go(step, { returnTo, purpose: "SIGN_IN" });
    },
    onError: (err) => bot.handle(err),
  });
  const locked = errorCode(signIn.error) === "ACCOUNT_LOCKED";
  const [email = "", password = ""] = watch(["email", "password"]);

  return (
    <div>
      <h1 className="text-page-title">Sign in</h1>
      <p className="mt-1.5 text-meta">
        {AL_TEXT.newHere}{" "}
        <Link href={`/register?returnTo=${encodeURIComponent(returnTo)}`} className="font-medium text-brand-600 hover:underline">
          Join
        </Link>
      </p>
      <div className="mt-8 space-y-5">
        {sessionEnded && !signIn.isError && <Notice tone="info">{AL_TEXT.pleaseSignIn}</Notice>}
        <ProviderButtons returnTo={returnTo} />
        <Divider label="or with email" />
        <form noValidate onSubmit={handleSubmit((v) => signIn.mutate(v))} className="space-y-4">
          {signIn.isError && !bot.required && (
            <Notice
              tone="danger"
              action={
                locked && (
                  <Link href="/forgot-password" className="text-sm font-medium underline">
                    Forgot password?
                  </Link>
                )
              }
            >
              {authErrorText(signIn.error)}
            </Notice>
          )}
          <Field label="Email" htmlFor="email" error={formState.errors.email?.message} count={{ value: email.length, max: AL.EMAIL_MAX }}>
            <Input id="email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!formState.errors.email} {...register("email")} />
          </Field>
          <Field label="Password" htmlFor="password" error={formState.errors.password?.message} count={{ value: password.length, max: AL.PASSWORD_MAX }}>
            <PasswordInput id="password" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} invalid={!!formState.errors.password} {...register("password")} />
          </Field>
          <div className="flex justify-end">
            {/* AL 6.2: "Forgot password" still works during a lock. */}
            <Link href="/forgot-password" className="text-sm font-medium text-brand-600 hover:underline">
              Forgot password?
            </Link>
          </div>
          <BotChallenge challenge={bot} />
          <Button type="submit" size="lg" className="w-full" loading={signIn.isPending} disabled={bot.required && !bot.token}>
            Sign in
          </Button>
        </form>
        <DemoAccounts returnTo={returnTo} />
      </div>
    </div>
  );
}
