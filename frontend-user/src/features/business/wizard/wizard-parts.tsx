"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button, Checkbox } from "@/components/ui";
import type { ListingConsent } from "@/services/business.service";
import { cn } from "@/lib/cn";
import { legalSchema, type LegalValues } from "../schemas/listing.schema";

export function WizardProgress({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div>
      <p className="text-meta">Step {current + 1} of {steps.length}</p>
      <ol className="mt-2 flex gap-1.5" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === current ? "step" : undefined}>
            <span className={cn("block h-1.5 rounded-full", i < current ? "bg-navy-900" : i === current ? "bg-brand-500" : "bg-navy-50")} />
            <span className={cn("mt-1.5 hidden text-xs lg:block", i === current ? "font-medium text-ink" : "text-muted")}>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Back / Next bar. Sticky at the bottom on mobile. There is no Skip in Part 1 (BL 3.2.3). */
export function WizardActions({ onBack, busy, last, hideNext }: { onBack?: () => void; busy?: boolean; last?: boolean; hideNext?: boolean }) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-6 flex justify-between gap-3 border-t border-line bg-surface px-5 py-3 sm:static sm:mx-0 sm:px-0 sm:pb-0">
      <Button variant="outline" onClick={onBack} disabled={!onBack || busy}><ArrowLeft className="h-4 w-4" />Back</Button>
      {hideNext ? <span className="self-center text-caption">Save the pin to continue.</span> : <Button type="submit" loading={busy}>{last ? <>Publish listing <Check className="h-4 w-4" /></> : <>Next <ArrowRight className="h-4 w-4" /></>}</Button>}
    </div>
  );
}

/** BL 4.8.1: three required checkboxes, each linking to the full document, none pre-ticked. */
export function LegalStep({ onSubmit, onBack, busy }: { onSubmit: (consents: ListingConsent[]) => void; onBack: () => void; busy?: boolean }) {
  const { register, handleSubmit, formState: { errors } } = useForm<LegalValues>({ resolver: zodResolver(legalSchema), defaultValues: { terms: false as true, privacy: false as true, moderation: false as true } });
  const err = errors.terms?.message ?? errors.privacy?.message ?? errors.moderation?.message;
  const doc = (href: string, label: string) => <Link href={href} target="_blank" className="font-medium text-brand-700 underline">{label}</Link>;
  // BL 4.8.2: the time of each acceptance is recorded; the API stamps the document version.
  const accept = () => {
    const at = new Date().toISOString();
    onSubmit([{ document: "BUSINESS_TERMS", acceptedAt: at }, { document: "PRIVACY", acceptedAt: at }, { document: "CONTENT_POLICY", acceptedAt: at }]);
  };
  return (
    <form onSubmit={handleSubmit(accept)} noValidate className="space-y-4">
      <Checkbox id="terms" label={<>I accept the {doc("/business-terms", "Business Terms of Service")}</>} {...register("terms")} />
      <Checkbox id="privacy" label={<>I accept the {doc("/privacy", "Privacy Policy")}</>} {...register("privacy")} />
      <Checkbox id="moderation" label={<>I accept the {doc("/content-policy", "Content Moderation Policy")}</>} {...register("moderation")} />
      {err && <p role="alert" className="text-xs font-medium text-danger">{err}</p>}
      <WizardActions onBack={onBack} busy={busy} last />
    </form>
  );
}
