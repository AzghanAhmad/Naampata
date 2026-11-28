"use client";

import { PHOTO_UPLOAD_AVAILABLE } from "@/constants/features";
import { useRef, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { ImagePlus, X } from "lucide-react";
import { Button, ConfirmDialog, Field, Input, Radio, Select, Textarea, toast } from "@/components/ui";
import { LIMITS } from "@/constants/limits";
import { businessService } from "@/services/business.service";
import { formatViewerDateTime } from "@/features/items/lib/time";
import { BO_TYPES } from "@/features/items/lib/opportunity-fields";
import type { ItemKind } from "@/types/item";
import { computedAuctionEnd, validateSearchTerm, type ItemValues } from "../../schemas/item.schema";
import { TagInput } from "../../components/primitives";
import { ChoiceField, useErr } from "./field-utils";

const I = LIMITS.item;
/** Rule 4.3.1 table: which delivery types each feature offers. HYBRID is shown as "In person and online". */
const DELIVERY: Record<Exclude<ItemKind, "OPPORTUNITY">, { value: string; label: string }[]> = {
  OFFER: [{ value: "IN_PERSON", label: "In person" }, { value: "WE_COME_TO_YOU", label: "We come to you" }, { value: "ONLINE", label: "Online" }, { value: "HYBRID", label: "In person and online" }],
  EVENT: [{ value: "IN_PERSON", label: "In person" }, { value: "ONLINE", label: "Online" }, { value: "HYBRID", label: "In person and online" }],
  AUCTION: [{ value: "IN_PERSON", label: "In person" }, { value: "ONLINE", label: "Online" }, { value: "HYBRID", label: "In person and online" }],
};

function ImagesField({ required }: { required: boolean }) {
  const { control } = useFormContext<ItemValues>();
  const err = useErr();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Controller control={control} name="images" render={({ field }) => (
      <Field label={`Images${required && PHOTO_UPLOAD_AVAILABLE ? "" : " (optional)"}`} required={required && PHOTO_UPLOAD_AVAILABLE} error={err("images")} hint={PHOTO_UPLOAD_AVAILABLE ? "Up to 10. The first is the thumbnail." : "Photo upload is coming soon. You can send your post without images for now."} count={{ value: field.value.length, max: I.images }}>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={async (e) => {
          const files = Array.from(e.target.files ?? []).slice(0, I.images - field.value.length);
          e.target.value = "";
          setBusy(true);
          try {
            const res = await Promise.all(files.map((f) => businessService.uploadPhoto(f)));
            field.onChange([...field.value, ...res.map((r) => r.url)]);
          } catch (ex) {
            toast.error("Upload failed", ex instanceof Error ? ex.message : undefined);
          } finally {
            setBusy(false);
          }
        }} />
        <div className="flex flex-wrap gap-2">
          {field.value.map((url, i) => (
            <div key={url} className="relative h-20 w-20 overflow-hidden rounded-xl bg-canvas">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Image ${i + 1}${i === 0 ? " (thumbnail)" : ""}`} className="h-full w-full object-cover" />
              <button type="button" aria-label={`Remove image ${i + 1}`} className="absolute top-1 right-1 rounded bg-white/90 p-0.5" onClick={() => field.onChange(field.value.filter((u) => u !== url))}><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <Button variant="outline" className="h-20 w-20" loading={busy} disabled={field.value.length >= I.images} onClick={() => input.current?.click()} aria-label="Add images"><ImagePlus className="h-5 w-5" /></Button>
        </div>
      </Field>
    )} />
  );
}

/** BO 4.1 field 2: six types, each with its helper line. Changing after answering clears the type fields (confirm first). */
function OpportunityTypeField() {
  const { control, setValue, getValues } = useFormContext<ItemValues>();
  const err = useErr();
  const [pending, setPending] = useState<string | null>(null);
  return (
    <Controller control={control} name="category" render={({ field }) => {
      const answered = () => Object.values(getValues("details")).some((x) => (Array.isArray(x) ? x.length > 0 : typeof x === "string" ? x.trim() !== "" : false));
      const pick = (t: string) => {
        if (t === field.value) return;
        if (field.value && answered()) return setPending(t);
        field.onChange(t);
      };
      return (
        <fieldset className="space-y-2">
          <legend className="text-label">Opportunity type<span className="ml-0.5 text-brand-600">*</span></legend>
          {BO_TYPES.map((t) => (
            <div key={t.type}>
              <Radio name="category" value={t.type} label={t.type} checked={field.value === t.type} onChange={() => pick(t.type)} />
              <p className="ml-6 text-caption">{t.helper}</p>
            </div>
          ))}
          {err("category") && <p role="alert" className="text-xs font-medium text-danger">{err("category")}</p>}
          <ConfirmDialog
            open={pending !== null}
            onClose={() => setPending(null)}
            onConfirm={() => { setValue("details", {}, { shouldDirty: true }); field.onChange(pending); setPending(null); }}
            title="Change type?"
            confirmLabel="Change type"
          >
            <p className="text-body">Your answers for {field.value} will be cleared.</p>
          </ConfirmDialog>
        </fieldset>
      );
    }} />
  );
}

/** AU 4.1 fields 1–6 (and the same opening fields for OF/EV/BO), top to bottom. */
export function BasicsFields({ kind, categories, titleLabel }: { kind: ItemKind; categories: readonly string[]; titleLabel: string }) {
  const { register, watch, control } = useFormContext<ItemValues>();
  const err = useErr();
  const isBO = kind === "OPPORTUNITY";
  return (
    <div className="space-y-5">
      <Field label={titleLabel} htmlFor="title" required error={err("title")} count={{ value: watch("title").length, max: I.title }}>
        <Input id="title" maxLength={I.title} invalid={!!err("title")} {...register("title")} />
      </Field>
      <Field label={isBO ? "Description" : "Description (optional)"} htmlFor="description" required={isBO} error={err("description")} count={{ value: watch("description").length, max: I.description }}
        hint={kind === "AUCTION" ? "What is being sold, how many lots, and their condition." : isBO ? "Don't state who the partner must be. Say what they must bring." : undefined}>
        <Textarea id="description" rows={5} maxLength={I.description} invalid={!!err("description")} {...register("description")} />
      </Field>
      <ImagesField required={!isBO} />
      {isBO ? <OpportunityTypeField /> : (
        <Field label={kind === "AUCTION" ? "Auction category" : "Category"} htmlFor="category" required error={err("category")}
          hint={kind === "AUCTION" ? "What is being sold, never who is selling. Two kinds of goods means two auctions." : kind === "OFFER" && watch("category") === "Free Add-On" ? "Always free delivery? Set it on your profile instead." : undefined}>
          <Select id="category" invalid={!!err("category")} {...register("category")}>
            <option value="">Choose one</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
      )}
      {!isBO && (
        <>
          <Controller control={control} name="searchTerms" render={({ field }) => (
            <Field label="Search terms (optional)" htmlFor="terms" hint="One word each, up to 30 letters, any language.">
              <TagInput id="terms" value={field.value} onChange={field.onChange} max={I.searchTerms} maxLength={I.searchTerm} validate={validateSearchTerm} placeholder="e.g. tractor" />
            </Field>
          )} />
          <ChoiceField
            name="delivery"
            required
            label={kind === "AUCTION" ? "How can people take part?" : kind === "EVENT" ? "How do people attend?" : "Delivery type"}
            options={DELIVERY[kind]}
          />
        </>
      )}
    </div>
  );
}

/** AU 4.1 fields 16–18. Typed in the item's zone, labelled with it (Rule 6.7.2). */
export function DateFields({ kind, zoneLabel }: { kind: ItemKind; zoneLabel: string }) {
  const { register, watch, control } = useFormContext<ItemValues>();
  const err = useErr();
  const names: Record<ItemKind, [string, string]> = {
    OFFER: ["Deal starts", "Deal ends"], EVENT: ["Event starts", "Event ends"], AUCTION: ["Auction starts", "Auction ends (optional)"], OPPORTUNITY: ["", "Open until"],
  };
  const [s, e] = names[kind];
  const values = watch();
  const computed = kind === "AUCTION" ? computedAuctionEnd(values) : null;
  return (
    <div className="space-y-3">
      <p className="text-caption">Times are in {zoneLabel}.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Visible from" htmlFor="visibleFrom" required error={err("visibleFrom")} hint="Defaults to now.">
          <Input id="visibleFrom" type="datetime-local" invalid={!!err("visibleFrom")} {...register("visibleFrom")} />
        </Field>
        {kind !== "OPPORTUNITY" && (
          <Field label={s} htmlFor="startsAt" required error={err("startsAt")}>
            <Input id="startsAt" type="datetime-local" invalid={!!err("startsAt")} {...register("startsAt")} />
          </Field>
        )}
        <Field label={e} htmlFor="endsAt" required={kind !== "AUCTION"} error={err("endsAt")} hint={kind === "OPPORTUNITY" ? "Up to 180 days after Visible from. The post ends at 23:59 that day." : undefined}>
          {kind === "OPPORTUNITY" ? (
            <Controller control={control} name="endsAt" render={({ field }) => (
              <Input id="endsAt" type="date" invalid={!!err("endsAt")} value={field.value.slice(0, 10)} onChange={(ev) => field.onChange(ev.target.value ? `${ev.target.value}T23:59` : "")} />
            )} />
          ) : <Input id="endsAt" type="datetime-local" invalid={!!err("endsAt")} {...register("endsAt")} />}
        </Field>
      </div>
      {computed && <p className="text-meta">Ends at end of day, venue time ({formatViewerDateTime(computed.toISOString())} for you).</p>}
    </div>
  );
}
