import Image from "next/image";
import { Clock, ExternalLink, Phone } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui";
import { DAY_NAMES, formatTime } from "@/lib/hours";
import { formatDate, formatPhone } from "@/lib/format";
import { ITEM_LABELS, type ItemBase, type ItemKind } from "@/types/item";
import type { PublicListing } from "@/types/listing";
import { RichText } from "./rich-text";
import { HoursStatus } from "./hours-status";
import { HoursZoneNote } from "./hours-zone-note";

const PRICE_LABEL = { BUDGET: "Budget", MID_RANGE: "Mid-range", PREMIUM: "Premium", LUXURY: "Luxury" } as const;
const MODE_LABEL = { PHYSICAL: "Physical location", HOME_BASED: "Home-based", ONLINE: "Online / digital only", AT_CUSTOMER: "At the customer's location", MOBILE_UNIT: "Mobile unit" } as const;

/** BL 4.13.7: Products sit after Description and before Amenities; no products → no section. */
export function AboutSection({ listing }: { listing: PublicListing }) {
  return (
    <>
      {listing.description && (
        <section aria-labelledby="about-title">
          <h2 id="about-title" className="text-section-title">About</h2>
          <RichText text={listing.description} className="mt-3 text-body text-ink/90" />
        </section>
      )}
      {listing.products.length > 0 && (
        <section aria-labelledby="products-title">
          <h2 id="products-title" className="text-section-title">Products</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {listing.products.map((p) => (
              <li key={p} dir="auto" className="rounded-full border border-line bg-surface px-3 py-1 text-sm">{p}</li>
            ))}
          </ul>
        </section>
      )}
      {listing.amenities.length > 0 && (
        <section aria-labelledby="amenities-title">
          <h2 id="amenities-title" className="text-section-title">Amenities & facilities</h2>
          {/* BL 4.14.4: claims by the business, shown as plain text, never as a badge or trust signal. */}
          <p className="mt-3 text-body text-ink/90">{listing.amenities.join(" · ")}</p>
        </section>
      )}
    </>
  );
}

export function HoursCard({ listing }: { listing: PublicListing }) {
  // BL 4.9.2: no hours, no status at all.
  if (!listing.hours) return null;
  const city = listing.address.cityName;
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><Clock className="h-4 w-4 text-brand-500" />Hours</span>} description={<HoursZoneNote timezone={listing.hours.timezone} cityName={city} />} />
      <CardBody className="space-y-3">
        <HoursStatus hours={listing.hours} cityName={city} />
        <dl className="space-y-1.5 text-sm">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const day = listing.hours!.days.find((x) => x.day === d);
            const value = day?.open24h ? "Open 24 hours" : !day || day.closed || !day.ranges.length ? "Closed" : day.ranges.map((r) => `${formatTime(r.open)} – ${formatTime(r.close)}`).join(", ");
            return (
              <div key={d} className="flex justify-between gap-4">
                <dt className="text-muted">{DAY_NAMES[d]}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            );
          })}
        </dl>
      </CardBody>
    </Card>
  );
}

/** Steps 2, 13, 15–18 and 11 languages: plain text, never a badge (BL 4.16.4, 4.18.1, 8.16). */
export function DetailsCard({ listing }: { listing: PublicListing }) {
  const years = listing.yearEstablished ? new Date().getFullYear() - listing.yearEstablished : undefined;
  const rows: [string, string | undefined][] = [
    ["Where they operate", listing.operatingModes.map((m) => MODE_LABEL[m]).join(", ")],
    ["Price range", listing.priceRange && PRICE_LABEL[listing.priceRange]],
    ["What they offer", listing.offeringTypes?.join(", ")],
    ["How they work", listing.workModes?.join(", ")],
    ["Legal structure", listing.legalStructure],
    ["Who they sell to", listing.sellsTo?.join(", ")],
    ["Experience", years !== undefined ? `${years} ${years === 1 ? "year" : "years"} in business` : undefined],
    ["Team", listing.employees && listing.employees !== "Prefer not to say" ? listing.employees : undefined],
    ["Languages", listing.languages.length ? listing.languages.join(", ") : undefined],
  ];
  const shown = rows.filter(([, v]) => v);
  const extraPhones = listing.contact.extraPhones ?? [];
  return (
    <Card>
      <CardHeader title="Details" />
      <CardBody className="space-y-5">
        <dl className="space-y-3 text-sm">
          {shown.map(([k, v]) => (
            <div key={k}>
              <dt className="text-caption">{k}</dt>
              <dd dir="auto">{v}</dd>
            </div>
          ))}
        </dl>
        {extraPhones.length > 0 && (
          <div>
            <h3 className="text-label">More numbers</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {extraPhones.map((p) => (
                <li key={p.e164}><a href={`tel:${p.e164}`} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline"><Phone className="h-3.5 w-3.5" aria-hidden /><span dir="auto">{p.label}</span> · {formatPhone(p.e164)}</a></li>
              ))}
            </ul>
          </div>
        )}
        {listing.links.length > 0 && (
          <div>
            <h3 className="text-label">Links</h3>
            <ul className="mt-2 space-y-1.5">
              {listing.links.map((l) => (
                <li key={l.url}>
                  {/* BL 4.19.4 / 3.16.8: outbound links carry nofollow noopener. */}
                  <a href={l.url} target="_blank" rel="nofollow noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
                    <span dir="auto">{l.label ?? l.url}</span> <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

/** BL 4.11.9: photos in no album show first, then each album in the owner's order; the album picture is its first photo. */
export function PhotosSection({ listing }: { listing: PublicListing }) {
  if (listing.photos.length === 0) return null;
  const loose = listing.photos.filter((p) => !p.album || !listing.albums?.includes(p.album));
  const albums = (listing.albums ?? []).map((a) => ({ name: a, photos: listing.photos.filter((p) => p.album === a) })).filter((a) => a.photos.length);
  const grid = (photos: PublicListing["photos"], lead: boolean) => (
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((p, i) => (
        <li key={p.id} className={lead && i === 0 ? "relative col-span-2 row-span-2 aspect-[4/3] overflow-hidden rounded-2xl sm:col-span-2" : "relative aspect-[4/3] overflow-hidden rounded-2xl"}>
          <Image src={p.url} alt={p.alt || `${listing.name} photo`} fill sizes="(min-width: 640px) 33vw, 50vw" className="object-cover transition-transform duration-300 hover:scale-[1.02]" />
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="photos-title" className="space-y-6">
      <div>
        <h2 id="photos-title" className="text-section-title">Photos</h2>
        {loose.length > 0 && grid(loose, true)}
      </div>
      {albums.map((a) => (
        <div key={a.name}>
          <h3 className="text-card-title" dir="auto">{a.name}</h3>
          {grid(a.photos, false)}
        </div>
      ))}
    </section>
  );
}

const ITEM_SECTIONS: { kind: ItemKind; title: string }[] = [
  { kind: "OFFER", title: "Offers" },
  { kind: "EVENT", title: "Events" },
  { kind: "AUCTION", title: "Auctions" },
  { kind: "OPPORTUNITY", title: "Business opportunities" },
];

/** BL 4D.1–4D.2: four sections, each only while it has a Live item; soonest ending first; no badge, no count. */
export function ItemsSection({ items }: { items: ItemBase[] }) {
  if (items.length === 0) return null;
  const endOf = (i: ItemBase) => i.endsAt ?? i.visibleUntil ?? "9999";
  return (
    <>
      {ITEM_SECTIONS.map(({ kind, title }) => {
        const rows = items.filter((i) => i.kind === kind).sort((a, b) => endOf(a).localeCompare(endOf(b)));
        if (!rows.length) return null;
        return (
          <section key={kind} aria-labelledby={`items-${kind}`} className="scroll-mt-24">
            <h2 id={`items-${kind}`} className="text-section-title">{title}</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {rows.map((i) => (
                <li key={i.id} className="hover-pop flex gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-canvas">
                    {i.images[0] && <Image src={i.images[0]} alt="" fill sizes="80px" className="object-cover" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-caption">{ITEM_LABELS[i.kind].singular}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm font-semibold" dir="auto">{i.title}</p>
                    {(i.endsAt ?? i.visibleUntil) && <p className="mt-0.5 text-caption">Ends {formatDate((i.endsAt ?? i.visibleUntil)!)}</p>}
                  </div>
                </li>
              ))}
            </ul>
            {/* TODO(spec): no public URL pattern is defined yet for Offer/Event/Auction/Opportunity detail pages. */}
          </section>
        );
      })}
    </>
  );
}

/** BL 4.20: the business's own questions and answers; customers never ask publicly. */
export function FaqSection({ listing }: { listing: PublicListing }) {
  if (listing.faqs.length === 0) return null;
  return (
    <section aria-labelledby="faq-title">
      <h2 id="faq-title" className="text-section-title">FAQs</h2>
      <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
        {listing.faqs.map((f) => (
          <details key={f.question} className="group px-5 py-4">
            <summary className="cursor-pointer list-none text-sm font-semibold marker:hidden" dir="auto">{f.question}</summary>
            <p className="mt-2 text-sm whitespace-pre-line text-muted" dir="auto">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** BL 8.18.1: exact wording, once, quietly, below the content. */
export function NoGuaranteeLine() {
  return (
    <p className="rounded-xl bg-canvas px-4 py-3 text-caption">
      This information was provided by the business. NAAMPATA does not check whether it is accurate or up to date. Please confirm with the business before you visit.
    </p>
  );
}
