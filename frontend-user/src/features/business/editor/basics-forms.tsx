"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Field, Input, Select } from "@/components/ui";
import { LIMITS } from "@/constants/limits";
import { basicsSchema, operateSchema, type BasicsValues, type OperateValues } from "../schemas/listing.schema";
import { OPERATING_MODES } from "../lib/listing-helpers";
import { FormActions, type StepFormProps } from "./form-kit";
import { cn } from "@/lib/cn";

export function BasicsForm({ defaults, onSubmit, busy, actions }: StepFormProps<BasicsValues>) {
  const { register, handleSubmit, watch, formState: { errors } } = useForm<BasicsValues>({ resolver: zodResolver(basicsSchema), defaultValues: defaults });
  const L = LIMITS.listing;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Field label="Business name" htmlFor="name" required error={errors.name?.message} hint="Enter it exactly as customers know it." count={{ value: watch("name")?.length ?? 0, max: L.name }}>
        <Input id="name" maxLength={L.name} invalid={!!errors.name} {...register("name")} />
      </Field>
      <Field label="Tagline" htmlFor="tagline" hint="One line about what you do." count={{ value: watch("tagline")?.length ?? 0, max: L.tagline }}>
        <Input id="tagline" maxLength={L.tagline} {...register("tagline")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <Field label="Title" htmlFor="contactTitle">
          <Select id="contactTitle" {...register("contactTitle")}>
            <option value="">—</option>
            {["Mr", "Ms", "Dr", "Other"].map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Contact person" htmlFor="contactName" hint="Never shown publicly." count={{ value: watch("contactName")?.length ?? 0, max: L.contactPerson }}>
          <Input id="contactName" maxLength={L.contactPerson} {...register("contactName")} />
        </Field>
      </div>
      <p className="text-caption">A listing is never transferable. If a business changes hands, the new owner starts a new listing.</p>
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}

export function OperateForm({ defaults, onSubmit, busy, actions }: StepFormProps<OperateValues>) {
  const { control, handleSubmit, watch, formState: { errors } } = useForm<OperateValues>({ resolver: zodResolver(operateSchema), defaultValues: defaults });
  const modes = watch("operatingModes");
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <fieldset>
        <legend className="text-label">Where does your business operate? Tick all that apply.</legend>
        <Controller
          control={control}
          name="operatingModes"
          render={({ field }) => (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {OPERATING_MODES.map((m) => {
                const on = field.value.includes(m.value);
                return (
                  <label key={m.value} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm", on ? "border-brand-500 bg-brand-50" : "border-line hover:border-slate-300")}>
                    <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={on} onChange={() => field.onChange(on ? field.value.filter((v) => v !== m.value) : [...field.value, m.value])} />
                    {m.label}
                  </label>
                );
              })}
            </div>
          )}
        />
      </fieldset>
      {errors.operatingModes && <p role="alert" className="text-xs font-medium text-danger">{errors.operatingModes.message}</p>}
      {modes.includes("PHYSICAL") && modes.includes("HOME_BASED") && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Your address will be shown publicly. Untick &apos;Physical location&apos; if you don&apos;t want that.</p>
      )}
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}
