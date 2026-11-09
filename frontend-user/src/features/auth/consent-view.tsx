"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button, Checkbox, Field, Input, Notice, Skeleton } from "@/components/ui";
import { ConsentLine } from "./consent-line";
import { FlowExpired } from "./flow-expired";
import { PROVIDER_LABEL } from "./provider-buttons";
import { useAuthFlow } from "./auth-flow.store";
import { useAuthStep, regionHint } from "./use-auth-step";
import { authErrorText } from "./errors";
import { consentSchema, type ConsentValues } from "@/schemas/auth.schema";
import { authService } from "@/services/auth.service";
import { AL, AL_TEXT } from "@/constants/auth";

/**
 * AL 3.2 step 4–5: the one screen after a new Google/Apple account — first and last name only when
 * Apple sent none, the optional marketing box (never pre-ticked) above the same age-and-terms button.
 */
export function ConsentView() {
  const { flow, hydrated } = useAuthFlow();
  if (!hydrated) return <Skeleton className="h-64 rounded-2xl" />;
  if (!flow || flow.kind !== "CONSENT") return <FlowExpired />;
  return <ConsentForm pendingToken={flow.pendingToken} needsName={flow.needsName} providerName={PROVIDER_LABEL[flow.provider]} returnTo={flow.returnTo} />;
}

function ConsentForm({ pendingToken, needsName, providerName, returnTo }: { pendingToken: string; needsName: boolean; providerName: string; returnTo: string }) {
  const go = useAuthStep();
  const { register, handleSubmit, watch, formState } = useForm<ConsentValues>({
    resolver: zodResolver(consentSchema(needsName)),
    defaultValues: { firstName: "", lastName: "", marketingOptIn: false },
  });
  const done = useMutation({
    mutationFn: (v: ConsentValues) =>
      authService.completeProviderJoin(pendingToken, {
        ...v,
        consent: { terms: AL_TEXT.consentLine, marketing: AL_TEXT.marketingBox },
        regionHint: regionHint(),
      }),
    onSuccess: (step) => go(step, { returnTo }),
  });
  const e = formState.errors;
  const [firstName = "", lastName = ""] = watch(["firstName", "lastName"]);

  return (
    <div>
      <h1 className="text-page-title">Almost done</h1>
      <p className="mt-1.5 text-meta">You&apos;re joining NAAMPATA with {providerName}.</p>
      <form noValidate onSubmit={handleSubmit((v) => done.mutate(v))} className="mt-8 space-y-4">
        {done.isError && <Notice tone="danger">{authErrorText(done.error)}</Notice>}
        {needsName && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="c-first" required error={e.firstName?.message} count={{ value: firstName.length, max: AL.NAME_MAX }}>
              <Input id="c-first" autoComplete="given-name" maxLength={AL.NAME_MAX} invalid={!!e.firstName} {...register("firstName")} />
            </Field>
            <Field label="Last name" htmlFor="c-last" required error={e.lastName?.message} count={{ value: lastName.length, max: AL.NAME_MAX }}>
              <Input id="c-last" autoComplete="family-name" maxLength={AL.NAME_MAX} invalid={!!e.lastName} {...register("lastName")} />
            </Field>
          </div>
        )}
        <Checkbox id="c-marketing" label={AL_TEXT.marketingBox} {...register("marketingOptIn")} />
        <Button type="submit" size="lg" className="w-full" loading={done.isPending}>
          {AL_TEXT.agreeButton}
        </Button>
        <ConsentLine />
      </form>
    </div>
  );
}
