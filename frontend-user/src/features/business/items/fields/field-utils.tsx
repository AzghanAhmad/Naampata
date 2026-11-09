"use client";

import { useFormContext, type Path } from "react-hook-form";
import { Field, Input, Radio, Textarea } from "@/components/ui";
import type { ItemValues } from "../../schemas/item.schema";

/** Read a nested error message by dotted path (details.* keys are dynamic). */
export function useErr() {
  const { formState: { errors } } = useFormContext<ItemValues>();
  return (path: string): string | undefined => {
    let cur: unknown = errors;
    for (const p of path.split(".")) cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[p] : undefined;
    const m = cur && typeof cur === "object" ? (cur as { message?: unknown }).message : undefined;
    return typeof m === "string" ? m : undefined;
  };
}

type DetailKey = `details.${string}`;

/** A text field with a live counter that stops at the limit (Rule 7.4.1). */
export function TextField({ name, label, max, hint, long, required, placeholder }: { name: Path<ItemValues>; label: string; max: number; hint?: string; long?: boolean; required?: boolean; placeholder?: string }) {
  const { register, watch } = useFormContext<ItemValues>();
  const err = useErr();
  const value = watch(name);
  const len = typeof value === "string" ? value.length : 0;
  const Comp = long ? Textarea : Input;
  const id = name.replace(/\./g, "-");
  return (
    <Field label={label} htmlFor={id} hint={hint} required={required} error={err(name)} count={{ value: len, max }}>
      <Comp id={id} maxLength={max} placeholder={placeholder} invalid={!!err(name)} {...register(name)} />
    </Field>
  );
}

export function DetailText({ name, label, max, hint, long }: { name: string; label: string; max: number; hint?: string; long?: boolean }) {
  return <TextField name={`details.${name}` as DetailKey} label={label} max={max} hint={hint} long={long} />;
}

export function DetailLink({ name, label, hint }: { name: string; label: string; hint?: string }) {
  const { register } = useFormContext<ItemValues>();
  const err = useErr();
  const path = `details.${name}` as DetailKey;
  return (
    <Field label={label} htmlFor={name} hint={hint} error={err(path)}>
      <Input id={name} type="url" placeholder="https://" invalid={!!err(path)} {...register(path)} />
    </Field>
  );
}

/** One-tap single choice. Options carry the stored value and the words shown. */
export function ChoiceField({ name, label, options, required, hint }: { name: Path<ItemValues>; label: string; options: { value: string; label: string; hint?: string }[]; required?: boolean; hint?: string }) {
  const { register } = useFormContext<ItemValues>();
  const err = useErr();
  const id = name.replace(/\./g, "-");
  return (
    <fieldset className="space-y-2" aria-describedby={err(name) ? `${id}-err` : undefined}>
      <legend className="text-label">{label}{required && <span className="ml-0.5 text-brand-600">*</span>}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map((o) => (
          <div key={o.value} className={o.hint ? "w-full" : undefined}>
            <Radio value={o.value} label={o.label} {...register(name)} />
            {o.hint && <p className="ml-6 text-caption">{o.hint}</p>}
          </div>
        ))}
      </div>
      {hint && <p className="text-caption">{hint}</p>}
      {err(name) && <p id={`${id}-err`} role="alert" className="text-xs font-medium text-danger">{err(name)}</p>}
    </fieldset>
  );
}

export function DetailChoice({ name, label, options, required, hint }: { name: string; label: string; options: string[]; required?: boolean; hint?: string }) {
  return <ChoiceField name={`details.${name}` as DetailKey} label={label} required={required} hint={hint} options={options.map((o) => ({ value: o, label: o }))} />;
}
