"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button, Checkbox, Field, Input, Notice } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "./password-input";
import { ProviderButtons, Divider } from "./provider-buttons";
import { BotChallenge, useBotChallenge } from "./bot-challenge";
import { ConsentLine } from "./consent-line";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep, regionHint } from "./use-auth-step";
import { authErrorText, fieldForError } from "./errors";
import { joinSchema, type JoinOutput, type JoinValues } from "@/schemas/auth.schema";
import { authService } from "@/services/auth.service";
import { AL, AL_TEXT } from "@/constants/auth";
import { safeReturnTo } from "./return-to";

/** AL 3.1 / AL 4.1 join screen. */
export function JoinForm() {
  const returnTo = safeReturnTo(useSearchParams().get("returnTo"));
  const go = useAuthStep();
  const bot = useBotChallenge();
  const { joinDraft, setJoinDraft, hydrated } = useAuthFlow();
  const { register, handleSubmit, watch, reset, setError, formState } = useForm<JoinValues, unknown, JoinOutput>({
    resolver: zodResolver(joinSchema),
    // AL 3.1 step 2: the marketing box is never pre-ticked.
    defaultValues: { email: "", firstName: "", lastName: "", password: "", marketingOptIn: false },
  });

  // "Change email" on the code screen comes back here with the form refilled (AL 4.2).
  useEffect(() => {
    if (hydrated && joinDraft) reset({ ...joinDraft, password: "" });
  }, [hydrated, joinDraft, reset]);

  const join = useMutation({
    mutationFn: (v: JoinOutput) =>
      authService.join({
        ...v,
        consent: { terms: AL_TEXT.consentLine, marketing: AL_TEXT.marketingBox },
        regionHint: regionHint(),
        botToken: bot.consume(),
      }),
    onSuccess: (step, v) => {
      setJoinDraft({ email: v.email, firstName: v.firstName, lastName: v.lastName, marketingOptIn: v.marketingOptIn });
      go(step, { returnTo, purpose: "JOIN" });
    },
    onError: (err) => {
      if (bot.handle(err)) return;
      const field = fieldForError(err);
      if (field) setError(field, { message: authErrorText(err) });
    },
  });
  const e = formState.errors;
  const [email, firstName, lastName, password] = watch(["email", "firstName", "lastName", "password"]);
  const generalError = join.isError && !fieldForError(join.error) && !bot.required ? authErrorText(join.error) : null;

  return (
    <div>
      <h1 className="text-page-title">Join NAAMPATA</h1>
      <p className="mt-1.5 text-meta">
        Already have an account?{" "}
        <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`} className="font-medium text-brand-600 hover:underline">
          Sign in
        </Link>
      </p>
      <div className="mt-8 space-y-5">
        <ProviderButtons returnTo={returnTo} />
        <Divider label="or with email" />
        <form noValidate onSubmit={handleSubmit((v) => join.mutate(v))} className="space-y-4">
          {generalError && <Notice tone="danger">{generalError}</Notice>}
          <Field label="Email" htmlFor="j-email" required error={e.email?.message} count={{ value: email?.length ?? 0, max: AL.EMAIL_MAX }}>
            <Input id="j-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!e.email} {...register("email")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="j-first" required error={e.firstName?.message} count={{ value: firstName?.length ?? 0, max: AL.NAME_MAX }}>
              <Input id="j-first" autoComplete="given-name" maxLength={AL.NAME_MAX} invalid={!!e.firstName} {...register("firstName")} />
            </Field>
            <Field label="Last name" htmlFor="j-last" required error={e.lastName?.message} count={{ value: lastName?.length ?? 0, max: AL.NAME_MAX }}>
              <Input id="j-last" autoComplete="family-name" maxLength={AL.NAME_MAX} invalid={!!e.lastName} {...register("lastName")} />
            </Field>
          </div>
          <Field label="Password" htmlFor="j-password" required error={e.password?.message} count={{ value: password?.length ?? 0, max: AL.PASSWORD_MAX }}>
            <PasswordInput id="j-password" autoComplete="new-password" maxLength={AL.PASSWORD_MAX} invalid={!!e.password} {...register("password")} />
          </Field>
          <StrengthMeter password={password ?? ""} />
          <Checkbox id="j-marketing" label={AL_TEXT.marketingBox} {...register("marketingOptIn")} />
          <BotChallenge challenge={bot} />
          <Button type="submit" size="lg" className="w-full" loading={join.isPending} disabled={bot.required && !bot.token}>
            {AL_TEXT.agreeButton}
          </Button>
          <ConsentLine />
        </form>
      </div>
    </div>
  );
}
