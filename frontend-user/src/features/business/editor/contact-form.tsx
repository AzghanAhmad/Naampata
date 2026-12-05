"use client";

import { useMemo } from "react";
import { Controller, useFieldArray, useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Field, Input, PhoneInput } from "@/components/ui";
import { LIMITS } from "@/constants/limits";
import { makeContactSchema, type ContactValues } from "../schemas/listing.schema";
import { LockedField } from "../components/primitives";
import { FormActions, type StepFormProps } from "./form-kit";

export function ContactForm({ defaults, onSubmit, busy, actions, isPaid, countryCode }: StepFormProps<ContactValues> & { countryCode?: string }) {
  const schema = useMemo(() => makeContactSchema(), []);
  const { control, register, handleSubmit, watch, formState: { errors } } = useForm<ContactValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const extras = useFieldArray({ control, name: "extraPhones" });
  const same = watch("whatsappSame");
  const phoneHint = "Choose the country code, then type the number.";

  // BL 4.7.1: the phone country code defaults from Step 4.
  const phoneField = (name: "phone" | "whatsapp" | `extraPhones.${number}.e164`, id: string, invalid: boolean) => (
    <Controller control={control} name={name} render={({ field }) => <PhoneInput id={id} value={field.value} onChange={field.onChange} defaultCountry={countryCode} invalid={invalid} />} />
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <p className="text-meta">Give a phone number or an email. One is enough. They are saved and shown straight away.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Primary phone" htmlFor="phone" hint={phoneHint} error={errors.phone?.message}>
            {phoneField("phone", "phone", !!errors.phone)}
          </Field>
        </div>
        <div className="space-y-2">
          <Field label="Business email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" maxLength={LIMITS.email} invalid={!!errors.email} {...register("email")} />
          </Field>
        </div>
      </div>
      <div className="space-y-3">
        <Checkbox id="whatsappSame" label="WhatsApp is the same as the primary phone" {...register("whatsappSame")} />
        {!same && (
          <div className="space-y-2">
            <Field label="WhatsApp number" htmlFor="whatsapp" hint="Not counted in the 5 named numbers." error={errors.whatsapp?.message}>
              {phoneField("whatsapp", "whatsapp", !!errors.whatsapp)}
            </Field>
          </div>
        )}
      </div>
      <LockedField locked={!isPaid} message="Extra named numbers are part of the Paid plan. Upgrade for up to 5.">
        <div className="space-y-3">
          <p className="text-label">Extra named numbers <span className="text-caption">({extras.fields.length}/{LIMITS.listing.extraPhones})</span></p>
          {extras.fields.map((f, i) => {
            return (
              <div key={f.id} className="space-y-2 rounded-xl border border-line p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <Field label="Label" htmlFor={`ep-l-${i}`} error={errors.extraPhones?.[i]?.label?.message} count={{ value: watch(`extraPhones.${i}.label`)?.length ?? 0, max: LIMITS.listing.phoneLabel }}>
                    <Input id={`ep-l-${i}`} maxLength={LIMITS.listing.phoneLabel} placeholder="Sales" {...register(`extraPhones.${i}.label`)} />
                  </Field>
                  <Field label="Number" htmlFor={`ep-n-${i}`} error={errors.extraPhones?.[i]?.e164?.message}>
                    {phoneField(`extraPhones.${i}.e164`, `ep-n-${i}`, !!errors.extraPhones?.[i]?.e164)}
                  </Field>
                  <Button variant="ghost" size="icon" className="self-end" aria-label={`Remove number ${i + 1}`} onClick={() => extras.remove(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          })}
          <Button variant="outline" size="sm" disabled={!isPaid || extras.fields.length >= LIMITS.listing.extraPhones} onClick={() => extras.append({ label: "", e164: "" })}>
            <Plus className="h-4 w-4" />Add number
          </Button>
        </div>
      </LockedField>
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}
