"use client";

import { Controller, useFormContext } from "react-hook-form";
import { Button, Checkbox, Field, Input, Select } from "@/components/ui";
import { BUSINESS_LIMITS } from "@/constants/limits";
import type { OwnerListing } from "@/services/business.service";
import { BIDDING_METHODS, RESERVE_LABEL } from "@/types/item";
import { boFieldsOf, type BoField } from "@/features/items/lib/opportunity-fields";
import { AUCTION_LIMITS, type ItemValues } from "../../schemas/item.schema";
import { CheckboxGroup } from "../../components/primitives";
import { ChoiceField, DetailChoice, DetailLink, DetailText, TextField, useErr } from "./field-utils";
import { VenueField } from "./venue-field";

const B = BUSINESS_LIMITS;

/** OF 4.1: no fields beyond the shared set. */
export function OfferFields() {
  return <p className="text-caption">Visibility days count from Visible from, not from Deal starts. You buy days in the NAAMPATA app after the offer passes its check.</p>;
}

export function EventFields({ listing }: { listing: OwnerListing }) {
  const { watch } = useFormContext<ItemValues>();
  return (
    <div className="space-y-5">
      <VenueField listing={listing} noun="event" />
      <DetailLink name="joinLink" label="Join link" hint="For Online or In person and online, add this or a booking link." />
      <DetailChoice name="entry" label="Entry" required options={["Free", "Paid"]} />
      {watch("details.entry") === "Paid" && <DetailText name="price" label="Price to attend" max={B.itemDetailText} hint="Information only. NAAMPATA never takes the money." />}
      <DetailLink name="bookingLink" label="How to book" />
    </div>
  );
}

/** AU 4.1 field 9: optional and at most one, so it can be cleared again (AU 4.1.6). */
function BiddingMethodField() {
  const { watch, setValue } = useFormContext<ItemValues>();
  const method = watch("auction.biddingMethod");
  return (
    <div className="space-y-1">
      <ChoiceField
        name="auction.biddingMethod"
        label="Bidding method (optional)"
        options={BIDDING_METHODS}
        hint={method ? undefined : "Auctions without a bidding method are hidden when buyers filter by method."}
      />
      {method && <Button variant="ghost" size="sm" onClick={() => setValue("auction.biddingMethod", "", { shouldDirty: true })}>Clear bidding method</Button>}
    </div>
  );
}

/** AU 4.1 fields 7–14. */
export function AuctionFields({ listing }: { listing: OwnerListing }) {
  const { register, watch } = useFormContext<ItemValues>();
  const err = useErr();
  const delivery = watch("delivery");
  const needsLink = delivery === "ONLINE" || delivery === "HYBRID";
  return (
    <div className="space-y-5">
      <VenueField listing={listing} noun="auction" />
      <Field label={needsLink ? "Bidding link" : "Bidding link (optional)"} htmlFor="auction-biddingLink" required={needsLink} error={err("auction.biddingLink")}
        hint="The web address where people bid. It is shown on the auction page only, never on the card.">
        <Input id="auction-biddingLink" type="url" placeholder="https://" invalid={!!err("auction.biddingLink")} {...register("auction.biddingLink")} />
      </Field>
      <BiddingMethodField />
      <ChoiceField
        name="auction.reserve"
        label="Reserve"
        required
        options={[{ value: "RESERVE", label: RESERVE_LABEL.RESERVE }, { value: "NO_RESERVE", label: RESERVE_LABEL.NO_RESERVE }]}
        hint="We never ask for or show the reserve amount."
      />
      <TextField name="auction.startingPrice" label="Starting price (optional)" max={AUCTION_LIMITS.startingPrice} hint={'Information only; NAAMPATA never takes the money. "Prices from" is fine for many lots.'} />
      <TextField name="auction.viewingTimes" label="Viewing times (optional)" max={AUCTION_LIMITS.viewingTimes} long hint="When and where buyers can inspect the items." />
      <TextField name="auction.howToTakePart" label="How to take part (optional)" max={AUCTION_LIMITS.howToTakePart} long hint="Registration, deposit or ID needed, in plain words. NAAMPATA never collects any of it." />
      <TextField name="auction.terms" label="Terms (optional)" max={AUCTION_LIMITS.terms} long hint={'For example "sold as seen" or "payment within 48 hours".'} />
    </div>
  );
}

const BO_CONFIRM =
  "I confirm that everything in this post is true; that my business has the right to offer this opportunity, and holds every registration, licence or disclosure the law requires where this post is aimed; that this post breaks no law there; and that I understand NAAMPATA takes no part in any deal, payment or agreement that follows.";

/** One BO 4.2 field. Multi-selects are checkbox groups; whole numbers are digit strings (0 to 99,999). */
function BoFieldInput({ f }: { f: BoField }) {
  const { control, register } = useFormContext<ItemValues>();
  const err = useErr();
  const path = `details.${f.key}` as const;
  if (f.kind === "text") return <DetailText name={f.key} label={f.label} max={f.max ?? 100} />;
  if (f.kind === "single") return <DetailChoice name={f.key} label={f.label} options={f.options ?? []} required={f.required} />;
  if (f.kind === "multi") {
    return (
      <Controller control={control} name={path} render={({ field }) => (
        <div className="space-y-2">
          <p className="text-label">{f.label}{f.required && <span className="ml-0.5 text-brand-600">*</span>}</p>
          <CheckboxGroup name={f.label} options={f.options ?? []} value={Array.isArray(field.value) ? field.value : []} onChange={field.onChange} />
          {err(path) && <p role="alert" className="text-xs font-medium text-danger">{err(path)}</p>}
          {/* BO 8.5: a Partnership where the partner brings only money reads as an investment offer; the hint never blocks. */}
          {f.key === "partnerBrings" && Array.isArray(field.value) && field.value.length === 1 && field.value[0] === "Capital" && (
            <p className="text-caption">A partner who only brings money is an investor. NAAMPATA does not carry investment offers.</p>
          )}
        </div>
      )} />
    );
  }
  const unit = f.unitKey ? (`details.${f.unitKey}` as const) : undefined;
  return (
    <Field label={f.label} htmlFor={`bo-${f.key}`} error={err(path)} hint="A whole number from 0 to 99,999.">
      <div className="flex gap-2">
        <Input id={`bo-${f.key}`} inputMode="numeric" maxLength={5} invalid={!!err(path)} {...register(path)} />
        {unit && (
          <Select aria-label={`${f.label} unit`} {...register(unit)}>
            {(f.options ?? []).map((o) => <option key={o}>{o}</option>)}
          </Select>
        )}
      </div>
    </Field>
  );
}

/** BO 4.2: the common fields live in BasicsFields; this renders the chosen type's own set and the BO 6.4 confirmation. */
export function OpportunityFields() {
  const { watch, register } = useFormContext<ItemValues>();
  const err = useErr();
  const type = watch("category");
  const fields = boFieldsOf(type, watch("details"));
  return (
    <div className="space-y-5">
      {!type && <p className="text-caption">Pick the opportunity type to see its questions.</p>}
      {type && <h3 className="text-card-title">{type} details</h3>}
      {fields.map((f) => <BoFieldInput key={f.key} f={f} />)}
      <div className="rounded-xl border border-line bg-canvas p-4">
        <Checkbox id="confirm" label={BO_CONFIRM} {...register("confirm")} />
        {err("confirm") && <p role="alert" className="mt-2 text-xs font-medium text-danger">{err("confirm")}</p>}
      </div>
    </div>
  );
}
