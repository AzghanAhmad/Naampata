"use client";

import Link from "next/link";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { businessService, type OwnerListing } from "@/services/business.service";
import { useCategories, useCityContext, useCountries, useListingAction, useMyListing, useSaveListing } from "../hooks/use-business";
import { needsPin } from "../lib/listing-helpers";
import { QueryBoundary } from "../components/primitives";
import { BasicsForm, OperateForm } from "./basics-forms";
import { CategoryForm } from "./category-form";
import { AddressForm, ServiceAreaForm } from "./location-forms";
import { ContactForm } from "./contact-form";
import { HoursForm } from "./hours-form";
import { AboutForm, LinksForm, ProductsForm, ProfileForm } from "./content-forms";
import { PhotosForm } from "./photos-form";
import { PinSection, type PinCity } from "./pin-section";
import * as M from "./mappers";

/** Sections in step order: Part 1 (Steps 1–8 minus consent), then Part 2 (Steps 9–20). */
const NAV = [
  ["basics", "Name"], ["operate", "Operate"], ["category", "Category"], ["location", "Address & pin"], ["service", "Service area"], ["contact", "Contact"],
  ["products", "Products"], ["hours", "Hours"], ["about", "Description"], ["photos", "Photos"], ["profile", "Price & profile"], ["links", "Links & FAQs"],
] as const;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card as="section" className="scroll-mt-28">
      <div id={id} className="scroll-mt-28" />
      <CardHeader title={title} description={description} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

function Editor({ l }: { l: OwnerListing }) {
  const save = useSaveListing();
  const cats = useCategories();
  const countries = useCountries();
  const city = useCityContext(l.address.cityId);
  const removePin = useListingAction<void>((id) => businessService.removePin(id), "Pin removed");
  const busy = save.isPending;
  const paid = l.plan === "PAID";
  const patch = (p: Partial<OwnerListing>) => save.mutate(p);
  const countryName = (code: string) => countries.data?.find((c) => c.code === code)?.name ?? code;

  /** BL 4.9.10: a new city brings its time zone; clock times stay. */
  async function saveAddress(next: Partial<OwnerListing>) {
    const newCity = next.address?.cityId;
    if (newCity && newCity !== l.address.cityId && l.hours) {
      const ctx = await businessService.cityContext(newCity);
      if (ctx) return patch({ ...next, hours: { ...l.hours, timezone: ctx.timezone } });
    }
    patch(next);
  }
  /** BL 13.17 / 4.9.12: a pin in another city updates the city once the owner confirms it, and the zone with it. */
  function savePin(pin: { lat: number; lng: number }, moved?: PinCity) {
    if (!moved) return patch({ address: { ...l.address, pin } });
    patch({
      address: { ...l.address, pin, cityId: moved.id, cityName: moved.name, area: undefined },
      hours: l.hours && moved.timezone ? { ...l.hours, timezone: moved.timezone } : l.hours,
    });
  }

  return (
    <div className="space-y-5">
      {l.heldChanges?.map((h) => (
        <Notice key={h.field} tone={h.failed ? "danger" : "info"} title={h.failed ? `${h.field}: ${h.failed}` : "We're checking this change. Your listing keeps its old details until then."}>
          {h.failed ? "Your listing keeps its old details. Fix the field below and save again." : h.field}
        </Notice>
      ))}
      <Section id="basics" title="Step 1 · Business name & tagline">
        <BasicsForm defaults={M.toBasics(l)} busy={busy} onSubmit={(v) => patch(M.fromBasics(v))} />
      </Section>
      <Section id="operate" title="Step 2 · Where does your business operate?">
        <OperateForm defaults={{ operatingModes: l.operatingModes }} busy={busy} onSubmit={(v) => patch({ operatingModes: v.operatingModes, deliveryLabel: M.deliveryLabelFor(v.operatingModes) })} />
      </Section>
      <Section id="category" title="Step 3 · Category">
        <CategoryForm isPaid={paid} defaults={M.toCategory(l)} busy={busy} onSubmit={(v) => patch(M.fromCategory(v, cats.data ?? []))} />
      </Section>
      <Section id="location" title="Steps 4–5 · Business address & map pin">
        <AddressForm modes={l.operatingModes} defaults={M.toAddress(l)} busy={busy} onSubmit={(v) => saveAddress(M.fromAddress(v, l))} />
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="text-card-title">Map pin</h3>
          <p className="mb-3 text-meta">{needsPin(l.operatingModes) ? "Required for a physical location. It can be moved at any time, never removed." : "Optional. Add it if customers come to you; you can remove it again."}</p>
          <PinSection
            address={l.address}
            saving={busy || removePin.isPending}
            onSave={savePin}
            onRemove={!needsPin(l.operatingModes) && l.address.pin ? () => removePin.mutate() : undefined}
          />
        </div>
      </Section>
      <Section id="service" title="Step 6 · Service area" description="Where you sell. It decides which cities you can appear in; your address decides how you rank.">
        <ServiceAreaForm ownCityId={l.address.cityId} defaults={M.toServiceArea(l)} busy={busy} onSubmit={(v) => patch(M.fromServiceArea(v, l.address.cityId, countryName))} />
      </Section>
      <Section id="contact" title="Step 7 · Contact details">
        <ContactForm isPaid={paid} countryCode={l.address.countryCode} defaults={M.toContact(l)} busy={busy} onSubmit={(v) => patch(M.fromContact(v))} />
      </Section>
      <Section id="products" title="Step 9 · Products" description="What products do you sell?">
        <ProductsForm isPaid={paid} defaults={l.products} busy={busy} onSave={(products) => patch({ products })} />
      </Section>
      <Section id="hours" title="Step 10 · Business hours">
        <HoursForm defaults={l.hours} cityTimezone={city.data?.timezone} busy={busy} onSave={(hours) => patch({ hours })} />
      </Section>
      <Section id="about" title="Step 11 · Description & languages">
        <AboutForm defaults={{ description: l.description ?? "", languages: l.languages }} busy={busy} onSubmit={(v) => patch({ description: v.description.trim() || undefined, languages: v.languages })} />
      </Section>
      <Section id="photos" title="Step 12 · Logo, cover & gallery photos">
        <PhotosForm isPaid={paid} defaults={{ logoUrl: l.logoUrl, coverUrl: l.coverUrl, photos: l.photos, albums: l.albums }} busy={busy} onSave={patch} />
      </Section>
      <Section id="profile" title="Steps 13–18 · Price, amenities & how you work">
        <ProfileForm defaults={M.toProfile(l)} busy={busy} onSubmit={(v) => patch(M.fromProfile(v))} />
      </Section>
      <Section id="links" title="Steps 19–20 · Website, links & FAQs">
        <LinksForm isPaid={paid} defaults={M.toLinks(l)} busy={busy} onSubmit={(v) => patch(M.fromLinks(v))} />
      </Section>
    </div>
  );
}

export function ListingEditor() {
  const q = useMyListing();
  return (
    <>
      <PageHeader
        title="Edit listing"
        breadcrumbs={[{ label: "Listing", href: "/account/business/listing" }, { label: "Edit" }]}
        description="Each section saves on its own."
      />
      <Notice tone="info" className="mb-5">Edits keep the listing Live. The old value stays public until the new one passes the check.</Notice>
      <nav aria-label="Sections" className="sticky top-16 z-10 -mx-1 mb-5 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface/95 p-1 backdrop-blur [scrollbar-width:none]">
        {NAV.map(([id, label]) => (
          <Link key={id} href={`#${id}`} className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-navy-50 hover:text-ink">{label}</Link>
        ))}
      </nav>
      <QueryBoundary query={q}>{(l) => <Editor l={l} />}</QueryBoundary>
    </>
  );
}
