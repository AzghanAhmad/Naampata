"use client";

import { useRef, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Bold, GripVertical, List, Plus, Trash2, X } from "lucide-react";
import { Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { BUSINESS_LIMITS, LIMITS, LISTING_EXTRA_LIMITS } from "@/constants/limits";
import { cn } from "@/lib/cn";
import { businessService } from "@/services/business.service";
import { aboutSchema, linksSchema, productLimitError, profileSchema, typeChars, type AboutValues, type LinksValues, type ProfileValues } from "../schemas/listing.schema";
import { CheckboxGroup, LockedField } from "../components/primitives";
import { useAmenityGroups, useLanguageList } from "../hooks/use-business";
import { EMPLOYEE_OPTIONS, LEGAL_STRUCTURES, OFFERING_TYPES, PRICE_RANGES, SELLS_TO, WORK_MODE_GROUPS } from "../lib/listing-helpers";
import { FormActions, type StepFormProps } from "./form-kit";

const L = LIMITS.listing;

/**
 * BL Step 9: tag input. Enter or a suggestion adds; 3–50 characters of letters, numbers, spaces and & - / '.
 * Suggestions after the third character never block free typing (BL 4.13.4). A product is deleted and
 * re-added, never edited in place (BL 4.13.9).
 */
export function ProductsForm({ defaults, onSave, busy, isPaid }: { defaults: string[]; onSave: (p: string[]) => void; busy?: boolean; isPaid?: boolean }) {
  const [products, setProducts] = useState(defaults);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const term = text.trim();
  const suggest = useQuery({
    queryKey: ["business", "product-suggestions", term.toLowerCase()],
    queryFn: () => businessService.productSuggestions(term),
    enabled: term.length >= LISTING_EXTRA_LIMITS.productSuggestAfterChars,
  });
  const freeCap = L.products.FREE;
  const hiddenFrom = isPaid ? Infinity : freeCap;

  async function add(name: string) {
    const t = name.trim().replace(/\s+/g, " ");
    if (t.length < L.product.min || !typeChars.test(t)) return;
    const limit = productLimitError(t, products, !!isPaid);
    if (limit) return setError(limit);
    setChecking(true);
    try {
      const refused = await businessService.checkProduct(t);
      if (refused) return setError(refused);
      setProducts((p) => [...p, t]);
      setText("");
      setError(null);
    } finally {
      setChecking(false);
    }
  }
  /** BL 4.13.5: after dropping to Free the owner may change which five stay visible. */
  function keepVisible(i: number) {
    setProducts((p) => {
      const next = [...p];
      const [item] = next.splice(i, 1);
      next.splice(freeCap - 1, 0, item);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="relative space-y-1.5">
        <label htmlFor="products" className="text-label">What you sell</label>
        <div className="flex gap-2">
          <Input
            id="products"
            value={text}
            maxLength={L.product.max}
            autoComplete="off"
            placeholder="Type a product and press Enter"
            invalid={!!error}
            onChange={(e) => {
              // Characters outside BL 4.13.1 are simply not accepted.
              const v = e.target.value;
              if (v && !typeChars.test(v)) return;
              setText(v);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void add(text);
              }
            }}
          />
          <Button variant="outline" loading={checking} disabled={term.length < L.product.min} onClick={() => add(text)}>Add</Button>
        </div>
        {error && <p role="alert" className="text-xs font-medium text-danger">{error}</p>}
        {term.length >= LISTING_EXTRA_LIMITS.productSuggestAfterChars && (suggest.data?.length ?? 0) > 0 && (
          <ul aria-label="Suggestions" className="flex flex-wrap gap-1.5 pt-1">
            {suggest.data!.map((s) => (
              <li key={s.name}>
                <button type="button" className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-brand-500" onClick={() => add(s.name)}>
                  {s.name}{s.parent && <span className="text-muted"> · {s.parent}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ul className="flex flex-wrap gap-2">
        {products.map((t, i) => {
          const hidden = i >= hiddenFrom;
          return (
            <li key={t} className={cn("inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-3 text-sm", hidden ? "border border-dashed border-line text-muted" : "bg-navy-50 text-navy-900")} dir="auto">
              {t}
              {hidden && <button type="button" className="ml-1 text-xs font-medium text-brand-700 hover:underline" onClick={() => keepVisible(i)}>Show this one</button>}
              <button type="button" aria-label={`Remove ${t}`} onClick={() => setProducts((p) => p.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-navy-100"><X className="h-3.5 w-3.5" /></button>
            </li>
          );
        })}
      </ul>
      <p className="text-caption">
        {products.length}/{isPaid ? L.products.PAID : freeCap} used.
        {!isPaid && products.length > freeCap && " Products beyond the fifth are hidden, not deleted, and return with the Paid plan."}
      </p>
      <div className="flex justify-end border-t border-line pt-4"><Button loading={busy} onClick={() => onSave(products)}>Save products</Button></div>
    </div>
  );
}

/** BL Step 11 toolbar: bold and bullet lists only. */
function DescriptionEditor({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function wrapBold() {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const next = `${value.slice(0, a)}**${value.slice(a, b) || "bold"}**${value.slice(b)}`;
    if (next.length <= L.description.max) onChange(next);
  }
  function bullets() {
    const el = ref.current;
    if (!el) return;
    const start = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const endIdx = value.indexOf("\n", el.selectionEnd);
    const end = endIdx === -1 ? value.length : endIdx;
    const block = value.slice(start, end).split("\n").map((l) => (l.startsWith("- ") ? l : `- ${l}`)).join("\n");
    const next = value.slice(0, start) + block + value.slice(end);
    if (next.length <= L.description.max) onChange(next);
  }
  return (
    <div className={cn("overflow-hidden rounded-xl border", invalid ? "border-danger" : "border-line")}>
      <div className="flex gap-1 border-b border-line bg-canvas px-2 py-1">
        <Button variant="ghost" size="icon" aria-label="Bold" onClick={wrapBold}><Bold className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" aria-label="Bullet list" onClick={bullets}><List className="h-4 w-4" /></Button>
      </div>
      <textarea ref={ref} id="description" dir="auto" rows={8} maxLength={L.description.max} value={value} onChange={(e) => onChange(e.target.value)} className="block w-full resize-y border-0 bg-surface px-3.5 py-2.5 text-sm text-ink focus:ring-0 focus:outline-none" />
    </div>
  );
}

/** BL 4.10.1–4.10.4: list first, type your own; a typed duplicate of a list entry merges into the list spelling. */
function LanguagesInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const list = useLanguageList();
  const [text, setText] = useState("");
  const term = text.trim();
  const matches = term ? (list.data ?? []).filter((l) => l.toLowerCase().startsWith(term.toLowerCase()) && !value.includes(l)).slice(0, 6) : [];
  function add(raw: string) {
    const t = raw.trim().replace(/\s+/g, " ");
    if (!t) return;
    const listed = list.data?.find((l) => l.toLowerCase() === t.toLowerCase());
    const name = listed ?? t;
    if (!value.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...value, name]);
    setText("");
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id="lang"
          dir="auto"
          value={text}
          maxLength={L.language}
          placeholder="Type a language, e.g. Spa…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(matches[0] ?? text);
            }
          }}
        />
        <Button variant="outline" disabled={!term} onClick={() => add(matches[0] ?? text)}>Add</Button>
      </div>
      {matches.length > 0 && (
        <ul aria-label="Matching languages" className="flex flex-wrap gap-1.5">
          {matches.map((m) => <li key={m}><button type="button" className="rounded-full border border-line px-2.5 py-0.5 text-xs hover:border-brand-500" onClick={() => add(m)}>{m}</button></li>)}
        </ul>
      )}
      <ul className="flex flex-wrap gap-2">
        {value.map((t) => (
          <li key={t} className="inline-flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-1.5 pl-3 text-sm text-navy-900" dir="auto">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-navy-100"><X className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AboutForm({ defaults, onSubmit, busy, actions }: StepFormProps<AboutValues>) {
  const { control, handleSubmit, watch, formState: { errors } } = useForm<AboutValues>({ resolver: zodResolver(aboutSchema), defaultValues: defaults });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Controller control={control} name="description" render={({ field }) => (
        <Field label="Business description" htmlFor="description" error={errors.description?.message} hint="Bold, bullet lists and line breaks only." count={{ value: watch("description")?.length ?? 0, max: L.description.max }}>
          <DescriptionEditor value={field.value} onChange={field.onChange} invalid={!!errors.description} />
        </Field>
      )} />
      <Controller control={control} name="languages" render={({ field }) => (
        <Field label="Business languages" htmlFor="lang" hint="Languages you serve customers in. Shown on your profile only.">
          <LanguagesInput value={field.value} onChange={field.onChange} />
        </Field>
      )} />
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}

export function ProfileForm({ defaults, onSubmit, busy }: StepFormProps<ProfileValues>) {
  const groups = useAmenityGroups();
  const { control, register, handleSubmit, formState: { errors } } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: defaults });
  const year = new Date().getFullYear();
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <div id="price" className="scroll-mt-28 space-y-2">
        <p className="text-label">Price range</p>
        <Controller control={control} name="priceRange" render={({ field }) => (
          <div role="radiogroup" aria-label="Price range" className="flex flex-wrap gap-2">
            {PRICE_RANGES.map((p) => {
              const on = field.value === p.value;
              return (
                <button key={p.value} type="button" role="radio" aria-checked={on} onClick={() => field.onChange(on ? "" : p.value)} className={cn("rounded-full border px-4 py-1.5 text-sm", on ? "border-navy-900 bg-navy-900 text-white" : "border-line hover:border-slate-300")}>
                  {p.label}
                </button>
              );
            })}
          </div>
        )} />
      </div>
      <div id="amenities" className="scroll-mt-28 space-y-3">
        <p className="text-label">Amenities & facilities</p>
        <Controller control={control} name="amenities" render={({ field }) => (
          <div className="space-y-3">
            {groups.data?.map((g) => (
              <div key={g.group}>
                <p className="mb-1.5 text-caption">{g.group}</p>
                <CheckboxGroup name={g.group} options={g.options} value={field.value} onChange={field.onChange} />
              </div>
            ))}
          </div>
        )} />
      </div>
      <div id="offer" className="scroll-mt-28 space-y-2">
        <p className="text-label">What does your business offer?</p>
        <Controller control={control} name="offeringTypes" render={({ field }) => <CheckboxGroup name="What does your business offer?" options={OFFERING_TYPES} value={field.value} onChange={field.onChange} />} />
      </div>
      <div id="work" className="scroll-mt-28 space-y-3">
        <p className="text-label">How does your business work?</p>
        <Controller control={control} name="workModes" render={({ field }) => (
          <div className="space-y-3">
            {WORK_MODE_GROUPS.map((g) => (
              <div key={g.group}>
                <p className="mb-1.5 text-caption">{g.group}</p>
                <CheckboxGroup name={g.group} options={g.options} value={field.value} onChange={field.onChange} />
                {g.group === "Franchise" && (
                  <p className="mt-1.5 text-caption">Franchisor: you own a brand that others run under licence. Franchisee: you run a branch of someone else&apos;s brand.</p>
                )}
              </div>
            ))}
          </div>
        )} />
        <Field label="Legal structure" htmlFor="legalStructure">
          <Select id="legalStructure" {...register("legalStructure")}>
            <option value="">Not set</option>
            {LEGAL_STRUCTURES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
      </div>
      <div id="sells" className="scroll-mt-28 space-y-2">
        <p className="text-label">Who do you sell to?</p>
        <Controller control={control} name="sellsTo" render={({ field }) => <CheckboxGroup name="Who do you sell to?" options={SELLS_TO} value={field.value} onChange={field.onChange} />} />
      </div>
      <div id="experience" className="grid scroll-mt-28 gap-4 sm:grid-cols-2">
        <Field label="Year established" htmlFor="yearEstablished" error={errors.yearEstablished?.message}>
          <Select id="yearEstablished" {...register("yearEstablished")}>
            <option value="">Not set</option>
            {Array.from({ length: year - BUSINESS_LIMITS.yearEstablishedMin + 1 }, (_, i) => year - i).map((y) => <option key={y} value={String(y)}>{y}</option>)}
          </Select>
        </Field>
        <Field label="Number of employees" htmlFor="employees">
          <Select id="employees" {...register("employees")}>
            <option value="">Not set</option>
            {EMPLOYEE_OPTIONS.map((e) => <option key={e}>{e}</option>)}
          </Select>
        </Field>
      </div>
      <FormActions busy={busy} />
    </form>
  );
}

/** BL Steps 19–20. Locked rows are shown greyed and anything typed is kept (BL 4.19.2, 6.6). */
export function LinksForm({ defaults, onSubmit, busy, isPaid }: StepFormProps<LinksValues>) {
  const { control, register, handleSubmit, watch, setError, formState: { errors } } = useForm<LinksValues>({ resolver: zodResolver(linksSchema), defaultValues: defaults });
  const links = useFieldArray({ control, name: "links" });
  const faqs = useFieldArray({ control, name: "faqs" });
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const L10 = L.links.PAID;

  function addLink() {
    if (links.fields.length >= L10) return setError("links", { message: "A listing holds up to 10 links." });
    links.append({ url: "https://", label: "" });
  }
  const linkRow = (i: number) => (
    <div key={links.fields[i].id} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
      <Field label={i === 0 ? "Business website" : `Link ${i + 1}`} htmlFor={`url-${i}`} error={errors.links?.[i]?.url?.message}>
        <Input id={`url-${i}`} type="url" placeholder="https://" invalid={!!errors.links?.[i]?.url} {...register(`links.${i}.url`)} />
      </Field>
      <Field label="Label (optional)" htmlFor={`ll-${i}`} count={{ value: watch(`links.${i}.label`)?.length ?? 0, max: L.linkLabel }}>
        <Input id={`ll-${i}`} maxLength={L.linkLabel} {...register(`links.${i}.label`)} />
      </Field>
      <Button variant="ghost" size="icon" className="self-end" aria-label={`Remove link ${i + 1}`} onClick={() => links.remove(i)}><Trash2 className="h-4 w-4" /></Button>
    </div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <div className="space-y-3">
        <p className="text-label">Website & links <span className="text-caption">({links.fields.length}/{isPaid ? L10 : L.links.FREE})</span></p>
        <p className="text-caption">Add any link you choose, such as a social page or a booking page. Each must start with https://.</p>
        {links.fields.slice(0, L.links.FREE).map((_, i) => linkRow(i))}
        {(isPaid || links.fields.length > L.links.FREE) && (
          <LockedField locked={!isPaid} message="Links 2 to 10 are part of the Paid plan.">
            <div className="space-y-3">{links.fields.slice(L.links.FREE).map((_, k) => linkRow(k + L.links.FREE))}</div>
          </LockedField>
        )}
        {errors.links?.message && <p role="alert" className="text-xs font-medium text-danger">{errors.links.message}</p>}
        {isPaid || links.fields.length < L.links.FREE ? (
          <Button variant="outline" size="sm" onClick={addLink}><Plus className="h-4 w-4" />Add link</Button>
        ) : (
          <LockedField locked message="Links 2 to 10 are part of the Paid plan."><Button variant="outline" size="sm" disabled><Plus className="h-4 w-4" />Add link</Button></LockedField>
        )}
      </div>
      <div id="faqs" className="scroll-mt-28 space-y-3">
        <p className="text-label">FAQs <span className="text-caption">({faqs.fields.length}/{L.faqs})</span></p>
        <p className="text-caption">You write both the question and the answer. Drag to reorder.</p>
        <LockedField locked={!isPaid} message="FAQs are part of the Paid plan. Upgrade for up to 10.">
          <ol className="space-y-3">
            {faqs.fields.map((f, i) => (
              <li
                key={f.id}
                draggable
                onDragStart={() => setDragFrom(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragFrom !== null && dragFrom !== i) faqs.move(dragFrom, i); setDragFrom(null); }}
                className={cn("space-y-2 rounded-xl border border-line bg-surface p-3", dragFrom === i && "opacity-60")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-caption"><GripVertical className="h-4 w-4 cursor-grab" aria-hidden />FAQ {i + 1}</span>
                  <span className="flex gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Move FAQ ${i + 1} up`} disabled={i === 0} onClick={() => faqs.move(i, i - 1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Move FAQ ${i + 1} down`} disabled={i === faqs.fields.length - 1} onClick={() => faqs.move(i, i + 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Remove FAQ ${i + 1}`} onClick={() => faqs.remove(i)}><Trash2 className="h-4 w-4" /></Button>
                  </span>
                </div>
                <Field label="Question" htmlFor={`q-${i}`} error={errors.faqs?.[i]?.question?.message} count={{ value: watch(`faqs.${i}.question`)?.length ?? 0, max: BUSINESS_LIMITS.faqQuestion }}>
                  <Input id={`q-${i}`} dir="auto" maxLength={BUSINESS_LIMITS.faqQuestion} {...register(`faqs.${i}.question`)} />
                </Field>
                <Field label="Answer" htmlFor={`a-${i}`} error={errors.faqs?.[i]?.answer?.message} count={{ value: watch(`faqs.${i}.answer`)?.length ?? 0, max: BUSINESS_LIMITS.faqAnswer }}>
                  <Textarea id={`a-${i}`} dir="auto" rows={3} maxLength={BUSINESS_LIMITS.faqAnswer} {...register(`faqs.${i}.answer`)} />
                </Field>
              </li>
            ))}
          </ol>
          <Button variant="outline" size="sm" className="mt-3" disabled={!isPaid || faqs.fields.length >= L.faqs} onClick={() => faqs.append({ question: "", answer: "" })}><Plus className="h-4 w-4" />Add FAQ</Button>
        </LockedField>
        {!isPaid && faqs.fields.length === 0 && <Badge tone="neutral">Paid plan</Badge>}
      </div>
      <FormActions busy={busy} />
    </form>
  );
}
