"use client";

import { useMemo, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, X } from "lucide-react";
import { Button, CardSkeleton, CategoryPicker, ErrorState, Field, Input } from "@/components/ui";
import { LIMITS } from "@/constants/limits";
import { cn } from "@/lib/cn";
import { businessService } from "@/services/business.service";
import { isOtherCategory } from "@/services/category.service";
import type { CategoryRef } from "@/types/listing";
import { categorySchema, typeChars, type CategoryValues } from "../schemas/listing.schema";
import { useCategories } from "../hooks/use-business";
import { LockedField } from "../components/primitives";
import { FormActions, type StepFormProps } from "./form-kit";

/** Display path: a typed business type replaces the word "Other", which is never shown (BL 4.3.13.2). */
export function categoryPathText(c: CategoryRef, typed?: string) {
  if (isOtherCategory(c.id) && typed) return [...c.path.slice(0, -1), typed].join(" › ");
  return c.path.join(" › ");
}

/**
 * BL 4.3.2.1: a collapsed field that opens the grouped list: each category is a heading with its
 * sub-categories under it. Type to search (headings stay). A category with nothing inside is a normal option.
 */
function CategoryField({ all, value, onPick, label, invalid }: { all: CategoryRef[]; value: string; onPick: (id: string) => void; label: string; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const chosen = all.find((c) => c.id === value);
  return (
    <div className={cn("rounded-xl border bg-surface", invalid ? "border-danger" : "border-line")}>
      <button type="button" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm">
        <span className={chosen ? "text-ink" : "text-muted"}>{chosen ? chosen.path.join(" › ") : "Choose a category"}</span>
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-90")} aria-hidden />
      </button>
      {open && (
        <div className="border-t border-line p-3">
          <CategoryPicker mode="single" categories={all} label={label} value={value} onChange={(id) => { onPick(id); setOpen(false); }} />
        </div>
      )}
    </div>
  );
}

/** BL 4.3.13: the typed business type box under an "Other" pick, with the BL 4.3.14 server result. */
function TypedTypeField({ id, value, onChange, error, existing, onPickExisting }: { id: string; value: string; onChange: (v: string) => void; error?: string; existing?: CategoryRef; onPickExisting: (c: CategoryRef) => void }) {
  return (
    <div className="space-y-1.5">
      <Field label="Your business type" htmlFor={id} hint="Can't find yours? Type it." error={existing ? undefined : error} count={{ value: value.length, max: LIMITS.listing.otherCategory.max }}>
        <Input id={id} maxLength={LIMITS.listing.otherCategory.max} invalid={!!error || !!existing} value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
      {existing && (
        <p role="alert" className="text-xs font-medium text-danger">
          This category already exists:{" "}
          <button type="button" className="font-semibold text-brand-700 underline" onClick={() => onPickExisting(existing)}>{existing.path.join(" › ")}</button>
        </p>
      )}
    </div>
  );
}

type TypeIssues = Record<string, { message?: string; existing?: CategoryRef }>;

export function CategoryForm({ defaults, onSubmit, busy, actions, isPaid }: StepFormProps<CategoryValues>) {
  const q = useCategories();
  const all = useMemo(() => q.data ?? [], [q.data]);
  const { control, handleSubmit, watch, setValue, formState: { errors } } = useForm<CategoryValues>({ resolver: zodResolver(categorySchema), defaultValues: defaults });
  const extras = useFieldArray({ control, name: "extras" });
  const [issues, setIssues] = useState<TypeIssues>({});
  const [checking, setChecking] = useState(false);
  const primaryId = watch("primaryId");

  if (q.isPending) return <CardSkeleton lines={3} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;

  /** BL 4.3.14: four server checks run before a typed name is saved. */
  async function submit(v: CategoryValues) {
    const rows: { key: string; text: string }[] = [];
    if (isOtherCategory(v.primaryId) && v.otherType.trim()) rows.push({ key: "primary", text: v.otherType.trim() });
    v.extras.forEach((e, i) => isOtherCategory(e.id) && e.otherType.trim() && rows.push({ key: `extra-${i}`, text: e.otherType.trim() }));
    setChecking(true);
    try {
      const results = await Promise.all(rows.map((r) => businessService.checkBusinessType(r.text)));
      const next: TypeIssues = {};
      results.forEach((res, i) => {
        if (res.ok) return;
        next[rows[i].key] = res.code === "EXISTS" ? { existing: res.category } : { message: `'${res.word}' isn't a type of business. Please type what your business is, like 'Haleem shop'.` };
      });
      setIssues(next);
      if (Object.keys(next).length === 0) onSubmit(v);
    } finally {
      setChecking(false);
    }
  }

  const typedChange = (key: string, set: (v: string) => void) => (v: string) => {
    // Characters outside BL 4.3.13 are shown as the Step 3 message rather than silently dropped.
    set(v);
    setIssues((s) => ({ ...s, [key]: v && !typeChars.test(v) ? { message: "Please use only letters, numbers, spaces and & - / '." } : {} }));
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      <div className="space-y-2">
        <p className="text-label">Primary category <span className="text-brand-600" aria-hidden>*</span></p>
        <Controller control={control} name="primaryId" render={({ field }) => <CategoryField all={all} value={field.value} onPick={(id) => { field.onChange(id); setValue("otherType", ""); }} label="Primary category" invalid={!!errors.primaryId} />} />
        {errors.primaryId && <p role="alert" className="text-xs font-medium text-danger">{errors.primaryId.message}</p>}
        <p className="text-caption">Pick the most precise category. Picking a category fills in every level above it.</p>
      </div>
      {isOtherCategory(primaryId) && (
        <Controller
          control={control}
          name="otherType"
          render={({ field }) => (
            <TypedTypeField
              id="otherType"
              value={field.value}
              onChange={typedChange("primary", field.onChange)}
              error={issues.primary?.message ?? errors.otherType?.message}
              existing={issues.primary?.existing}
              onPickExisting={(c) => { setValue("primaryId", c.id); setValue("otherType", ""); setIssues((s) => ({ ...s, primary: {} })); }}
            />
          )}
        />
      )}
      <LockedField locked={!isPaid} message="Extra categories are part of the Paid plan. Upgrade to add up to 3.">
        <div className="space-y-3">
          <p className="text-label">Extra categories <span className="text-caption">({extras.fields.length}/{LIMITS.listing.extraCategories})</span></p>
          {extras.fields.map((f, i) => {
            const id = watch(`extras.${i}.id`);
            const key = `extra-${i}`;
            return (
              <div key={f.id} className="space-y-2 rounded-xl border border-line p-3">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <Controller control={control} name={`extras.${i}.id`} render={({ field }) => <CategoryField all={all} value={field.value} onPick={(v) => { field.onChange(v); setValue(`extras.${i}.otherType`, ""); }} label={`Extra category ${i + 1}`} invalid={!!errors.extras?.[i]?.id} />} />
                  </div>
                  <Button variant="ghost" size="icon" aria-label={`Remove extra category ${i + 1}`} onClick={() => extras.remove(i)}><X className="h-4 w-4" /></Button>
                </div>
                {errors.extras?.[i]?.id && <p role="alert" className="text-xs font-medium text-danger">{errors.extras[i]?.id?.message}</p>}
                {isOtherCategory(id) && (
                  <Controller
                    control={control}
                    name={`extras.${i}.otherType`}
                    render={({ field }) => (
                      <TypedTypeField
                        id={`extraType-${i}`}
                        value={field.value}
                        onChange={typedChange(key, field.onChange)}
                        error={issues[key]?.message ?? errors.extras?.[i]?.otherType?.message}
                        existing={issues[key]?.existing}
                        onPickExisting={(c) => { setValue(`extras.${i}.id`, c.id); setValue(`extras.${i}.otherType`, ""); setIssues((s) => ({ ...s, [key]: {} })); }}
                      />
                    )}
                  />
                )}
              </div>
            );
          })}
          <Button variant="outline" size="sm" disabled={!isPaid || extras.fields.length >= LIMITS.listing.extraCategories} onClick={() => extras.append({ id: "", otherType: "" })}>Add extra category</Button>
        </div>
      </LockedField>
      <FormActions busy={busy || checking} actions={actions} />
    </form>
  );
}
