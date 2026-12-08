"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, Modal, Notice, Radio, Tabs, toast } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { ApiError, errorMessage } from "@/lib/api-client";
import { browserZone, utcToZonedInput } from "@/features/items/lib/time";
import { AUCTION_CATEGORIES, EVENT_CATEGORIES, ITEM_LABELS, OFFER_CATEGORIES, OPPORTUNITY_TYPES, type ItemKind } from "@/types/item";
import type { OwnerItem, OwnerItemInput, OwnerListing } from "@/services/business.service";
import { itemDefaults, itemSchema, type ItemValues } from "../schemas/item.schema";
import { useItem, useMyListing } from "../hooks/use-business";
import { QueryBoundary } from "../components/primitives";
import { BasicsFields, DateFields } from "./fields/shared-fields";
import { AuctionFields, EventFields, OfferFields, OpportunityFields } from "./fields/kind-fields";
import { ReachField } from "./fields/reach-field";
import { changedFields, itemToValues, valuesToInput } from "./item-mapping";
import { useCityInfo, useItemFlow } from "./use-items";
import { applyServerErrors } from "./server-errors";
import { REVIEW_WARNING, canEdit, isApproved, needsReview } from "./item-rules";
import { CanonicalPath } from "./canonical-path";
import { ITEM_LIST_LABEL, itemEditHref, itemHref, itemListHref } from "./item-paths";

const KINDS: ItemKind[] = ["OFFER", "EVENT", "AUCTION", "OPPORTUNITY"];
const CATS: Record<ItemKind, readonly string[]> = { OFFER: OFFER_CATEGORIES, EVENT: EVENT_CATEGORIES, AUCTION: AUCTION_CATEGORIES, OPPORTUNITY: OPPORTUNITY_TYPES };
const TITLE_LABEL: Record<ItemKind, string> = { OFFER: "Headline", EVENT: "Title", AUCTION: "Title", OPPORTUNITY: "Title" };

type Conflict = { fields: (keyof OwnerItemInput)[]; theirs: Partial<OwnerItemInput>; mine: Partial<OwnerItemInput>; then?: "submit" | "keep" };

/**
 * Rule 6.7.2 / AU 5.6: the item's zone is the venue city's for Events and Auctions, the business city's for an
 * online one, and the listing's saved zone otherwise. Typed times are read in that zone.
 */
function useItemZone(kind: ItemKind, listing: OwnerListing, form: ReturnType<typeof useForm<ItemValues>>) {
  const delivery = form.watch("delivery");
  const mode = form.watch("venueMode");
  const venueCityId = form.watch("venue.cityId");
  const venueCityName = form.watch("venue.cityName");
  const usesVenue = (kind === "EVENT" || kind === "AUCTION") && delivery !== "ONLINE" && mode === "ELSEWHERE" && !!venueCityId;
  const cityId = usesVenue ? venueCityId : listing.address.cityId;
  const info = useCityInfo(cityId);
  // An item always runs on its listing's city zone (OF 5.6), never the opening-hours zone or the browser's. The server enforces it too.
  const zone = info.data?.timezone ?? listing.hours?.timezone ?? browserZone();
  useEffect(() => {
    if (form.getValues("timezone") !== zone) form.setValue("timezone", zone);
  }, [zone, form]);
  return `${usesVenue ? venueCityName : listing.address.cityName} time`;
}

function ConflictDialog({ conflict, onResolve, onClose }: { conflict: Conflict; onResolve: (patch: Partial<OwnerItemInput>) => void; onClose: () => void }) {
  const [pick, setPick] = useState<Record<string, "mine" | "theirs">>({});
  const show = (v: unknown) => (v === undefined || v === "" ? "(empty)" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return (
    <Modal open onClose={onClose} title="Changed on another device" description="These fields were also changed elsewhere after you opened this form. Choose which value to keep for each."
      footer={<Button onClick={() => onResolve(Object.fromEntries(conflict.fields.map((f) => [f, pick[f] === "theirs" ? conflict.theirs[f] : conflict.mine[f]])) as Partial<OwnerItemInput>)}>Save my choices</Button>}>
      <div className="space-y-4">
        {conflict.fields.map((f) => (
          <fieldset key={f} className="space-y-1.5 rounded-xl border border-line p-3">
            <legend className="text-label capitalize">{f.replace(/([A-Z])/g, " $1").toLowerCase()}</legend>
            <Radio name={`c-${f}`} label={`Mine: ${show(conflict.mine[f])}`} checked={pick[f] !== "theirs"} onChange={() => setPick((p) => ({ ...p, [f]: "mine" }))} />
            <Radio name={`c-${f}`} label={`Other device: ${show(conflict.theirs[f])}`} checked={pick[f] === "theirs"} onChange={() => setPick((p) => ({ ...p, [f]: "theirs" }))} />
          </fieldset>
        ))}
      </div>
    </Modal>
  );
}

function ItemForm({ kind, listing, item, copyMode, backHref = itemListHref(kind) }: { kind: ItemKind; listing: OwnerListing; item?: OwnerItem; copyMode?: boolean; backHref?: string }) {
  const router = useRouter();
  const flow = useItemFlow();
  const initial = useMemo(
    () => (item ? itemToValues(item, listing) : itemDefaults(kind, { cityId: listing.address.cityId, cityName: listing.address.cityName, timezone: listing.hours?.timezone ?? browserZone() })),
    [item, kind, listing],
  );
  const form = useForm<ItemValues>({ resolver: zodResolver(itemSchema), defaultValues: initial });
  const zoneLabel = useItemZone(kind, listing, form);
  const baseline = useRef<OwnerItemInput>(valuesToInput(initial, listing));
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [reviewAsk, setReviewAsk] = useState<ItemValues | null>(null);
  // Pending, Scheduled and Live items are saved in place (no Draft / Submit steps); a Live one may go back to review.
  const inPlace = !!item && !copyMode && item.state !== "DRAFT";
  const approved = !!item && isApproved(item);
  const baseAt = useRef(item?.updatedAt);
  const noun = ITEM_LABELS[kind].noun;

  /** One save or submit at a time: a second click (or Draft + Submit together) can't create a duplicate post. */
  const lock = useRef(false);
  const [action, setAction] = useState<"draft" | "submit" | null>(null);
  const working = action !== null;
  const { dirtyFields } = form.formState;

  /** Field errors from the API go on their fields; anything else is one clear toast. */
  function report(e: unknown, title: string) {
    if (applyServerErrors(form, e)) toast.error(title, "Check the highlighted fields, fix them and try again.");
    else {
      const msg = errorMessage(e);
      toast.error(title, msg, /switched off/i.test(msg) ? { label: "Open Settings", href: "/account/business/settings" } : undefined);
    }
  }

  /**
   * "Visible from" (and an offer's start) default to a few minutes from when the form opened, and a saved Draft keeps the
   * time it was made. Left untouched they go stale and the check says "already passed". An untouched stale time simply
   * means "now"; one the owner typed is still checked.
   */
  function refreshStaleTimes() {
    const zone = form.getValues("timezone") || browserZone();
    const now = utcToZonedInput(new Date(Date.now() + 60_000), zone);
    const stale = (name: "visibleFrom" | "startsAt") => !dirtyFields[name] && !!form.getValues(name) && form.getValues(name) < utcToZonedInput(new Date(Date.now() - 60_000), zone);
    if (stale("visibleFrom")) form.setValue("visibleFrom", now);
    if (kind === "OFFER" && stale("startsAt")) form.setValue("startsAt", now);
  }

  async function saveExisting(v: ItemValues, then?: "submit" | "keep", forced?: Partial<OwnerItemInput>) {
    const next = valuesToInput(v, listing);
    const patch = forced ?? changedFields(baseline.current, next);
    try {
      if (Object.keys(patch).length) {
        const saved = await flow.saveFields.mutateAsync({ id: item!.id, patch, base: forced ? undefined : baseAt.current });
        baseAt.current = saved.updatedAt;
      }
      baseline.current = next;
      if (!then) toast.success("Draft saved");
      if (then === "keep") {
        toast.success(approved && needsReview(patch, item) ? "Sent back for review" : "Changes saved", approved && needsReview(patch, item) ? "It stays hidden until it is cleared; your paid days are kept." : undefined);
        router.push(itemHref(kind, item!.id));
      }
      if (then === "submit") {
        await flow.submitExisting.mutateAsync(item!.id);
        router.push(itemHref(kind, item!.id));
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === "FIELD_CONFLICT") {
        const d = e.details as { fields: (keyof OwnerItemInput)[]; theirs: Partial<OwnerItemInput> };
        setConflict({ fields: d.fields, theirs: d.theirs, mine: patch, then });
      } else report(e, then ? "Couldn't submit" : "Couldn't save the draft");
    }
  }

  async function onSaveDraft() {
    if (lock.current) return;
    lock.current = true;
    setAction("draft");
    try {
      const v = form.getValues();
      if (item) return await saveExisting(v);
      try {
        const d = await flow.createDraft.mutateAsync(valuesToInput(v, listing));
        router.replace(itemEditHref(kind, d.id));
      } catch (e) {
        report(e, "Couldn't save the draft");
      }
    } finally {
      lock.current = false;
      setAction(null);
    }
  }

  async function onSubmit(v: ItemValues) {
    if (lock.current) return;
    lock.current = true;
    setAction("submit");
    try {
      if (item && inPlace) {
        // A material change to a Live item asks first (the server re-checks).
        if (approved && needsReview(changedFields(baseline.current, valuesToInput(v, listing)), baseline.current) && !reviewAsk) { setReviewAsk(v); return; }
        return await saveExisting(v, "keep");
      }
      if (item) return await saveExisting(v, "submit");
      try {
        const created = await flow.submit.mutateAsync(valuesToInput(v, listing));
        router.push(itemHref(kind, created.id));
      } catch (e) {
        report(e, "Couldn't submit");
      }
    } finally {
      lock.current = false;
      setAction(null);
    }
  }

  function onInvalid() {
    toast.error("Couldn't submit", "Some fields need attention. They are marked below.");
    const first = Object.keys(form.formState.errors)[0];
    if (first) { try { form.setFocus(first as "title"); } catch { /* not focusable */ } }
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={(e) => { refreshStaleTimes(); return form.handleSubmit(onSubmit, onInvalid)(e); }} noValidate className="space-y-5">
        {copyMode && <Notice tone="info">This is a copy. Pick the new place under Reach, check everything, then submit.</Notice>}
        {approved && <Notice tone="warning" title="This post is approved">{REVIEW_WARNING} Changing a description, photos, search words, a link or price text applies straight away.</Notice>}
        {item?.state === "PENDING" && !item.checkFailure && <Notice tone="info">This post is waiting for review. Saving changes keeps it in review.</Notice>}
        {item?.checkFailure && <Notice tone="danger" title="Sent back to fix">{item.checkFailure.reason}</Notice>}
        <Card><CardBody><BasicsFields kind={kind} categories={CATS[kind]} titleLabel={TITLE_LABEL[kind]} /></CardBody></Card>
        {kind !== "OFFER" && (
          <Card><CardBody className="space-y-5">
            {kind === "EVENT" && <EventFields listing={listing} />}
            {kind === "AUCTION" && <AuctionFields listing={listing} />}
            {kind === "OPPORTUNITY" && <OpportunityFields />}
          </CardBody></Card>
        )}
        <Card>
          <CardHeader title="Where and when" />
          <CardBody className="space-y-5">
            <ReachField kind={kind} listing={listing} prefill={!item} />
            {kind === "OFFER" && <OfferFields />}
            <DateFields kind={kind} zoneLabel={zoneLabel} />
          </CardBody>
        </Card>
        <p className="text-caption">After it passes its check, you buy visibility days in the NAAMPATA app.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <ButtonLink href={backHref} variant="outline">Back</ButtonLink>
          {!inPlace && <Button variant="secondary" onClick={onSaveDraft} disabled={working} loading={action === "draft"}>Save as draft</Button>}
          <Button type="submit" disabled={working} loading={action === "submit"}>{inPlace ? "Save changes" : "Submit"}</Button>
        </div>
      </form>
      <ConfirmDialog
        open={!!reviewAsk}
        onClose={() => setReviewAsk(null)}
        title={`Send this ${noun} back for review?`}
        description={REVIEW_WARNING}
        confirmLabel="Save and send for review"
        loading={working}
        onConfirm={() => { const v = reviewAsk!; void onSubmit(v).finally(() => setReviewAsk(null)); }}
      />
      {conflict && (
        <ConflictDialog
          conflict={conflict}
          onClose={() => setConflict(null)}
          onResolve={(patch) => { const then = conflict.then; setConflict(null); void saveExisting(form.getValues(), then, patch); }}
        />
      )}
    </FormProvider>
  );
}

/** `fixedKind` gives a dedicated page for one kind (for example /account/business/offers/new); without it the kind comes from the tabs. */
export function ItemCreate({ fixedKind }: { fixedKind?: ItemKind }) {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("kind");
  const kind: ItemKind = fixedKind ?? (KINDS.includes(raw as ItemKind) ? (raw as ItemKind) : "OFFER");
  const listHref = itemListHref(kind);
  const q = useMyListing();
  return (
    <>
      <PageHeader title={`New ${ITEM_LABELS[kind].noun}`} breadcrumbs={[{ label: ITEM_LIST_LABEL[kind], href: listHref }, { label: "New" }]} description="Save as a draft at any point. After the check passes, buy days in the NAAMPATA app to show it." />
      {!fixedKind && <Tabs className="mb-5" items={KINDS.map((k) => ({ value: k, label: ITEM_LABELS[k].singular }))} value={kind} onChange={(k) => router.replace(`/account/business/items/new?kind=${k}`)} />}
      <QueryBoundary query={q}>{(l) => <ItemForm key={kind} kind={kind} listing={l} backHref={listHref} />}</QueryBoundary>
    </>
  );
}

/** Draft, Pending, Scheduled and Live items are edited; ended, cancelled, past and removed ones are duplicated instead. */
export function ItemEdit({ id }: { id: string }) {
  const params = useSearchParams();
  const listing = useMyListing();
  const item = useItem(id);
  return (
    <QueryBoundary query={listing}>
      {(l) => (
        <QueryBoundary query={item}>
          {(i: OwnerItem) => (
            <>
              <CanonicalPath kind={i.kind} id={i.id} edit />
              <PageHeader title={`Edit ${ITEM_LABELS[i.kind].noun}`} breadcrumbs={[{ label: ITEM_LIST_LABEL[i.kind], href: itemListHref(i.kind) }, { label: i.title || "Untitled", href: itemHref(i.kind, i.id) }, { label: "Edit" }]} />
              {canEdit(i) ? (
                <ItemForm kind={i.kind} listing={l} item={i} copyMode={params.get("copy") === "1"} />
              ) : (
                <Notice tone="info" action={<ButtonLink href={itemHref(i.kind, i.id)} size="sm" variant="outline">Back to it</ButtonLink>}>
                  This {ITEM_LABELS[i.kind].noun} has ended or been removed, so it can&apos;t be edited. Duplicate it to make a new version.
                </Notice>
              )}
            </>
          )}
        </QueryBoundary>
      )}
    </QueryBoundary>
  );
}
