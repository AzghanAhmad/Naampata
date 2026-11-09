"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input } from "@/components/ui";
import { CodeInput } from "@/features/auth/code-input";
import { LIMITS } from "@/constants/limits";
import { errorMessage } from "@/lib/api-client";
import { businessService, type ContactKind } from "@/services/business.service";
import { useAuthStore } from "@/stores/auth.store";
import { makeContactSchema, type ContactValues } from "../schemas/listing.schema";
import { DIAL_CODES } from "../lib/listing-helpers";
import { LockedField } from "../components/primitives";
import { FormActions, type StepFormProps } from "./form-kit";

/**
 * BL 4.7.8 / 4.7.9: a value is verified once by a 6-digit code before it is shown. Free listings get a
 * WhatsApp code only; Paid listings WhatsApp first, SMS if WhatsApp cannot deliver (AL 7.2).
 */
function VerifyControl({ kind, value, verified, isPaid, onVerified }: { kind: ContactKind; value: string; verified: boolean; isPaid?: boolean; onVerified: () => void }) {
  const accountEmail = useAuthStore((s) => s.user?.email);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const valueRef = useRef(value);
  useEffect(() => {
    if (valueRef.current !== value) {
      valueRef.current = value;
      setSent(false);
      setError(undefined);
    }
  }, [value]);
  if (!value) return null;
  if (verified) return <p className="flex items-center gap-1.5 text-xs font-medium text-success"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />Confirmed</p>;

  async function send() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await businessService.sendContactCode(kind, value.replace(/[\s()-]/g, ""), accountEmail);
      if (r.alreadyVerified) onVerified();
      else setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function confirm(code: string) {
    setBusy(true);
    setError(undefined);
    try {
      await businessService.confirmContactCode(kind, value.replace(/[\s()-]/g, ""), code);
      onVerified();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const route = kind === "EMAIL" ? "to this email address" : isPaid ? "by WhatsApp, or by SMS if WhatsApp can't deliver" : "by WhatsApp";
  return (
    <div className="space-y-2 rounded-xl bg-canvas p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">Not confirmed</Badge>
        <span className="text-caption">Shown only once confirmed. We send a 6-digit code {route}.</span>
      </div>
      {!sent ? (
        <>
          <Button size="sm" variant="outline" loading={busy} onClick={send}>Send code</Button>
          {error && <p role="alert" className="text-xs font-medium text-danger">{error}</p>}
        </>
      ) : (
        <CodeInput onComplete={confirm} onResend={send} error={error} loading={busy} className="py-1" />
      )}
    </div>
  );
}

export function ContactForm({ defaults, onSubmit, busy, actions, isPaid, countryCode, requireVerified = false }: StepFormProps<ContactValues> & { countryCode?: string; requireVerified?: boolean }) {
  const schema = useMemo(() => makeContactSchema(requireVerified), [requireVerified]);
  const { control, register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ContactValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const extras = useFieldArray({ control, name: "extraPhones" });
  const same = watch("whatsappSame");
  const dial = countryCode ? DIAL_CODES[countryCode] : undefined;
  const phoneHint = dial ? `International format, e.g. ${dial.example}` : "International format, starting with + and the country code.";

  /** A changed value restarts verification; returning to the original verified value restores it (BL 4.7.8). */
  const bindVerified = (field: Path<ContactValues>, flag: Path<ContactValues>, original: string, originalVerified: boolean) =>
    register(field, { onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValue(flag, originalVerified && e.target.value === original) });

  // BL 4.7.1: the phone country code defaults from Step 4.
  const prefill = (name: "phone" | "whatsapp") => () => {
    if (dial && !watch(name)) setValue(name, `${dial.code} `);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <p className="text-meta">Give a phone number or an email. One is enough. Each is confirmed by a code before it is shown.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Primary phone" htmlFor="phone" hint={phoneHint} error={errors.phone?.message}>
            <Input id="phone" type="tel" inputMode="tel" placeholder={dial?.example} invalid={!!errors.phone} onFocus={prefill("phone")} {...bindVerified("phone", "phoneVerified", defaults.phone, defaults.phoneVerified)} />
          </Field>
          <VerifyControl kind="PHONE" value={watch("phone").trim()} verified={watch("phoneVerified")} isPaid={isPaid} onVerified={() => setValue("phoneVerified", true, { shouldValidate: !!errors.phone })} />
        </div>
        <div className="space-y-2">
          <Field label="Business email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" maxLength={LIMITS.email} invalid={!!errors.email} {...bindVerified("email", "emailVerified", defaults.email, defaults.emailVerified)} />
          </Field>
          <VerifyControl kind="EMAIL" value={watch("email").trim()} verified={watch("emailVerified")} onVerified={() => setValue("emailVerified", true, { shouldValidate: !!errors.phone })} />
        </div>
      </div>
      <div className="space-y-3">
        <Checkbox id="whatsappSame" label="WhatsApp is the same as the primary phone" {...register("whatsappSame")} />
        {!same && (
          <div className="space-y-2">
            <Field label="WhatsApp number" htmlFor="whatsapp" hint="Not counted in the 5 named numbers." error={errors.whatsapp?.message}>
              <Input id="whatsapp" type="tel" placeholder={dial?.example} invalid={!!errors.whatsapp} onFocus={prefill("whatsapp")} {...bindVerified("whatsapp", "whatsappVerified", defaults.whatsapp, defaults.whatsappVerified)} />
            </Field>
            <VerifyControl kind="WHATSAPP" value={watch("whatsapp").trim()} verified={watch("whatsappVerified")} isPaid={isPaid} onVerified={() => setValue("whatsappVerified", true)} />
          </div>
        )}
      </div>
      <LockedField locked={!isPaid} message="Extra named numbers are part of the Paid plan. Upgrade for up to 5.">
        <div className="space-y-3">
          <p className="text-label">Extra named numbers <span className="text-caption">({extras.fields.length}/{LIMITS.listing.extraPhones})</span></p>
          {extras.fields.map((f, i) => {
            const original = defaults.extraPhones.find((p) => p.e164 === f.e164);
            return (
              <div key={f.id} className="space-y-2 rounded-xl border border-line p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <Field label="Label" htmlFor={`ep-l-${i}`} error={errors.extraPhones?.[i]?.label?.message} count={{ value: watch(`extraPhones.${i}.label`)?.length ?? 0, max: LIMITS.listing.phoneLabel }}>
                    <Input id={`ep-l-${i}`} maxLength={LIMITS.listing.phoneLabel} placeholder="Sales" {...register(`extraPhones.${i}.label`)} />
                  </Field>
                  <Field label="Number" htmlFor={`ep-n-${i}`} error={errors.extraPhones?.[i]?.e164?.message}>
                    <Input id={`ep-n-${i}`} type="tel" placeholder={dial?.example} {...bindVerified(`extraPhones.${i}.e164`, `extraPhones.${i}.verified`, original?.e164 ?? "", !!original?.verified)} />
                  </Field>
                  <Button variant="ghost" size="icon" className="self-end" aria-label={`Remove number ${i + 1}`} onClick={() => extras.remove(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
                <VerifyControl kind="EXTRA_PHONE" value={watch(`extraPhones.${i}.e164`).trim()} verified={watch(`extraPhones.${i}.verified`)} isPaid={isPaid} onVerified={() => setValue(`extraPhones.${i}.verified`, true)} />
              </div>
            );
          })}
          <Button variant="outline" size="sm" disabled={!isPaid || extras.fields.length >= LIMITS.listing.extraPhones} onClick={() => extras.append({ label: "", e164: "", verified: false })}>
            <Plus className="h-4 w-4" />Add number
          </Button>
        </div>
      </LockedField>
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}
