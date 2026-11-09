"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { CodeInput } from "@/features/auth/code-input";
import { copyrightSchema, type CopyrightForm as Values } from "@/schemas/support.schema";
import { supportService } from "@/services/support.service";
import { authService } from "@/services/auth.service";
import { LIMITS } from "@/constants/limits";

/** The sender's email is confirmed with a code before the complaint is filed (PRD-02 4.8). */
export function CopyrightForm() {
  const [stage, setStage] = useState<"form" | "code" | "done">("form");
  const [challenge, setChallenge] = useState("");
  const { register, handleSubmit, watch, formState } = useForm<Values>({ resolver: zodResolver(copyrightSchema) });
  const submit = useMutation({ mutationFn: supportService.copyright, onSuccess: (r) => { setChallenge(r.challengeId); setStage("code"); } });
  const what = watch("whatWasCopied") ?? "";

  if (stage === "done") {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <h2 className="mt-3 text-section-title">Complaint filed</h2>
        <p className="mt-1 text-meta">It goes to the top of our review queue. We&apos;ll email you the outcome.</p>
      </div>
    );
  }
  if (stage === "code") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-section-title">Confirm your email</h2>
        <p className="mt-1 text-meta">Enter the 6-digit code we just emailed you.</p>
        <CodeInput className="mt-5" onComplete={() => setStage("done")} onResend={() => authService.resendCode(challenge)} />
      </div>
    );
  }
  return (
    <form noValidate onSubmit={handleSubmit((v) => submit.mutate(v))} className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="cr-name" required error={formState.errors.name?.message}><Input id="cr-name" {...register("name")} /></Field>
        <Field label="Your email" htmlFor="cr-email" required error={formState.errors.email?.message}><Input id="cr-email" type="email" {...register("email")} /></Field>
      </div>
      <Field label="Link to the content on NAAMPATA" htmlFor="cr-link" required error={formState.errors.link?.message} hint="For example https://naampata.com/us/austin/...">
        <Input id="cr-link" type="url" {...register("link")} />
      </Field>
      <Field label="What was copied, and why it's yours" htmlFor="cr-what" required error={formState.errors.whatWasCopied?.message} count={{ value: what.length, max: LIMITS.copyright.what }}>
        <Textarea id="cr-what" rows={6} maxLength={LIMITS.copyright.what} {...register("whatWasCopied")} />
      </Field>
      <div className="flex justify-end"><Button type="submit" loading={submit.isPending}>Continue</Button></div>
    </form>
  );
}
