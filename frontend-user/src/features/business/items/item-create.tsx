"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, ButtonLink, Card, CardBody, CardHeader, Modal, Notice, Radio, Tabs, toast } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { ApiError, errorMessage } from "@/lib/api-client";
import { browserZone } from "@/features/items/lib/time";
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
import { canEdit, liveEditHint } from "./item-rules";

const KINDS: ItemKind[] = ["OFFER", "EVENT", "AUCTION", "OPPORTUNITY"];
const CATS: Record<ItemKind, readonly string[]> = { OFFER: OFFER_CATEGORIES, EVENT: EVENT_CATEGORIES, AUCTION: AUCTION_CATEGORIES, OPPORTUNITY: OPPORTUNITY_TYPES };
const TITLE_LABEL: Record<ItemKind, string> = { OFFER: "Headline", EVENT: "Title", AUCTION: "Title", OPPORTUNITY: "Title" };

type Conflict = { fields: (keyof OwnerItemInput)[]; theirs: Partial<OwnerItemInput>; mine: Partial<OwnerItemInput>; then?: "submit" };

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
  const zone = (kind === "EVENT" || kind === "AUCTION" ? info.data?.timezone : listing.hours?.timezone) ?? listing.hours?.timezone ?? browserZone();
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

function ItemForm({ kind, listing, item, copyMode, backHref = "/account/business/items" }: { kind: ItemKind; listing: OwnerListing; item?: OwnerItem; copyMode?: boolean; backHref?: string }) {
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
  const baseAt = useRef(item?.updatedAt);
  const noun = ITEM_LABELS[kind].noun;

  async function saveExisting(v: ItemValues, then?: "submit", forced?: Partial<OwnerItemInput>) {
    const next = valuesToInput(v, listing);
    const patch = forced ?? changedFields(baseline.current, next);
    try {
      if (Object.keys(patch).length) {
        const saved = await flow.saveFields.mutateAsync({ id: item!.id, patch, base: forced ? undefined : baseAt.current });
        baseAt.current = saved.updatedAt;
      }
      baseline.current = next;
      if (!then) toast.success("Draft saved");
      if (then === "submit") {
        await flow.submitExisting.mutateAsync(item!.id);
        router.push(`/account/business/items/${item!.id}`);
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === "FIELD_CONFLICT") {
        const d = e.details as { fields: (keyof OwnerItemInput)[]; theirs: Partial<OwnerItemInput> };
        setConflict({ fields: d.fields, theirs: d.theirs, mine: patch, then });
      } else if (!then) toast.error("Couldn't save the draft", errorMessage(e));
    }
  }

  function onSaveDraft() {
    const v = form.getValues();
    if (item) return void saveExisting(v);
    flow.createDraft.mutate(valuesToInput(v, listing), { onSuccess: (d) => router.replace(`/account/business/items/${d.id}/edit`) });
  }

  function onSubmit(v: ItemValues) {
    if (item) return void saveExisting(v, "submit");
    flow.submit.mutate(valuesToInput(v, listing), { onSuccess: (created) => router.push(`/account/business/items/${created.id}`) });
  }

  const busy = flow.submit.isPending || flow.submitExisting.isPending;
  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
        {copyMode && <Notice tone="info">This is a copy. Pick the new place under Reach, check everything, then submit.</Notice>}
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
        <p className="text-caption">After it passes its check, you buy visibility days in the NAAMPATA app. A live {noun} can&apos;t be edited.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <ButtonLink href={backHref} variant="outline">Back</ButtonLink>
          <Button variant="secondary" onClick={onSaveDraft} loading={flow.createDraft.isPending || flow.saveFields.isPending}>Save as draft</Button>
          <Button type="submit" loading={busy}>Submit</Button>
        </div>
      </form>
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
  const listHref = fixedKind ? `/account/business/${ITEM_LABELS[kind].segment}` : "/account/business/items";
  const q = useMyListing();
  return (
    <>
      <PageHeader title={`New ${ITEM_LABELS[kind].noun}`} breadcrumbs={[{ label: fixedKind ? ITEM_LABELS[kind].plural : "Offers & more", href: listHref }, { label: "New" }]} description="Save as a draft at any point. After the check passes, buy days in the NAAMPATA app to show it." />
      {!fixedKind && <Tabs className="mb-5" items={KINDS.map((k) => ({ value: k, label: ITEM_LABELS[k].singular }))} value={kind} onChange={(k) => router.replace(`/account/business/items/new?kind=${k}`)} />}
      <QueryBoundary query={q}>{(l) => <ItemForm key={kind} kind={kind} listing={l} backHref={listHref} />}</QueryBoundary>
    </>
  );
}

/** Rule 6.5.1: a Draft, or an item sent back to fix, is edited; nothing else is. */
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
              <PageHeader title={`Edit ${ITEM_LABELS[i.kind].noun}`} breadcrumbs={[{ label: "Offers & more", href: "/account/business/items" }, { label: i.title || "Untitled", href: `/account/business/items/${i.id}` }, { label: "Edit" }]} />
              {canEdit(i) ? (
                <ItemForm kind={i.kind} listing={l} item={i} copyMode={params.get("copy") === "1"} />
              ) : (
                <Notice tone="info" action={<ButtonLink href={`/account/business/items/${i.id}`} size="sm" variant="outline">Back to it</ButtonLink>}>
                  {["SCHEDULED", "LIVE"].includes(i.state) ? liveEditHint(i.kind) : "Only a draft, or an item sent back to fix, can be edited. Duplicate it to make a new version."}
                </Notice>
              )}
            </>
          )}
        </QueryBoundary>
      )}
    </QueryBoundary>
  );
}
