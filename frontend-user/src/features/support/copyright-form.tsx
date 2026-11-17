"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button, Checkbox, Field, Input, Notice, Textarea } from "@/components/ui";
import { CodeInput } from "@/features/auth/code-input";
import { copyrightSchema, type CopyrightForm as Values } from "@/schemas/support.schema";
import { supportService } from "@/services/support.service";
import { authService } from "@/services/auth.service";
import { errorMessage } from "@/lib/api-client";
import { LIMITS } from "@/constants/limits";
import { COPYRIGHT_COMPLAINT_TICK } from "@/constants/policy";

/**
 * PRD-02 4.8.1 (W19, W34). The typed name is the signature, so no postal address or phone is asked.
 * The sender's email is confirmed with a 6-digit code, then ONE confirmation screen replaces the old
 * confirmation email. One open complaint per email per item; the API refuses a second until decided.
 */
export function CopyrightForm() {
  const [stage, setStage] = useState<"form" | "code" | "done">("form");
  const [challenge, setChallenge] = useState("");
  const [filedLink, setFiledLink] = useState("");
  const { register, handleSubmit, watch, formState } = useForm<Values>({ resolver: zodResolver(copyrightSchema), defaultValues: { goodFaith: false } });
  const submit = useMutation({ mutationFn: supportService.copyright, onSuccess: (r) => { setChallenge(r.challengeId); setStage("code"); } });
  const confirm = useMutation({ mutationFn: (code: string) => supportService.confirmCopyright(challenge, code), onSuccess: (r) => { setFiledLink(r.link); setStage("done"); } });
  const what = watch("whatWasCopied") ?? "";
  const ticked = watch("goodFaith");

  if (stage === "done") {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <h2 className="mt-3 text-section-title">Your copyright complaint is filed</h2>
        {filedLink && <p className="mt-2 break-all text-meta">Content complained about: <a href={filedLink} className="font-medium text-brand-600 hover:underline">{filedLink}</a></p>}
        <p className="mt-2 text-meta">We will email you once when it is decided.</p>
      </div>
    );
  }
  if (stage === "code") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-section-title">Confirm your email</h2>
        <p className="mt-1 text-meta">Enter the 6-digit code we just emailed you.</p>
        {confirm.isError && <Notice tone="danger" className="mt-3">{errorMessage(confirm.error)}</Notice>}
        <CodeInput className="mt-5" onComplete={(code) => confirm.mutate(code)} onResend={() => authService.resendCode(challenge)} />
      </div>
    );
  }
  return (
    <form noValidate onSubmit={handleSubmit((v) => submit.mutate(v))} className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
      {submit.isError && <Notice tone="danger">{errorMessage(submit.error)}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your full name" htmlFor="cr-name" required error={formState.errors.name?.message} hint="Your typed name counts as your signature."><Input id="cr-name" {...register("name")} /></Field>
        <Field label="Your email" htmlFor="cr-email" required error={formState.errors.email?.message}><Input id="cr-email" type="email" {...register("email")} /></Field>
      </div>
      <Field label="Link to the content on NAAMPATA" htmlFor="cr-link" required error={formState.errors.link?.message} hint="For example https://naampata.com/us/austin/...">
        <Input id="cr-link" type="url" {...register("link")} />
      </Field>
      <Field label="What was copied, and why it's yours" htmlFor="cr-what" required error={formState.errors.whatWasCopied?.message} count={{ value: what.length, max: LIMITS.copyright.what }}>
        <Textarea id="cr-what" rows={6} maxLength={LIMITS.copyright.what} {...register("whatWasCopied")} />
      </Field>
      <div>
        <Checkbox id="cr-good-faith" label={COPYRIGHT_COMPLAINT_TICK} {...register("goodFaith")} />
        {formState.errors.goodFaith && <p role="alert" className="mt-1 text-xs font-medium text-danger">{formState.errors.goodFaith.message}</p>}
      </div>
      <div className="flex justify-end"><Button type="submit" loading={submit.isPending} disabled={!ticked}>Continue</Button></div>
    </form>
  );
}
