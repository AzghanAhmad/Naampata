"use client";

import { PenSquare } from "lucide-react";
import { ButtonLink, Card, CardBody, CardHeader } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatPhone } from "@/lib/format";
import { DAY_NAMES, formatTime } from "@/lib/hours";
import type { OwnerListing } from "@/services/business.service";
import { useMyListing } from "../hooks/use-business";
import { OPERATING_MODES, PRICE_RANGES, serviceAreaText } from "../lib/listing-helpers";
import { categoryPathText } from "../editor/category-form";
import { QueryBoundary } from "../components/primitives";

type Row = [string, React.ReactNode];

function Section({ title, anchor, rows }: { title: string; anchor: string; rows: Row[] }) {
  return (
    <Card>
      <CardHeader title={title} action={<ButtonLink href={`/account/business/listing/edit#${anchor}`} variant="ghost" size="sm"><PenSquare className="h-4 w-4" />Edit</ButtonLink>} />
      <CardBody>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[180px_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-label text-muted">{k}</dt>
              <dd className="text-body">{v === undefined || v === null || v === "" ? <span className="text-slate-400">Not added</span> : v}</dd>
            </div>
          ))}
        </dl>
      </CardBody>
    </Card>
  );
}

const list = (xs?: string[]) => (xs && xs.length ? xs.join(", ") : undefined);

function hoursText(l: OwnerListing) {
  if (!l.hours) return undefined;
  return (
    <ul className="space-y-0.5">
      {l.hours.days.map((d) => (
        <li key={d.day}>
          <span className="inline-block w-24">{DAY_NAMES[d.day]}</span>
          {d.open24h ? "Open 24 hours" : d.closed || !d.ranges.length ? "Closed" : d.ranges.map((r) => `${formatTime(r.open)} – ${formatTime(r.close)}`).join(", ")}
        </li>
      ))}
      <li className="text-caption">{l.hours.timezone}</li>
    </ul>
  );
}

export function ListingReadView() {
  const q = useMyListing();
  return (
    <>
      <PageHeader title="Your listing" description="Everything on your profile, grouped by step." actions={<ButtonLink href="/account/business/listing/edit"><PenSquare className="h-4 w-4" />Edit listing</ButtonLink>} />
      <QueryBoundary query={q}>
        {(l) => (
          <div className="space-y-5">
            <Section title="Name & tagline" anchor="basics" rows={[["Business name", l.name], ["Tagline", l.tagline], ["Contact person", l.contactPerson ? `${l.contactPerson.title ?? ""} ${l.contactPerson.name}`.trim() : undefined]]} />
            <Section title="Where you operate & category" anchor="operate" rows={[
              ["Operates", list(l.operatingModes.map((m) => OPERATING_MODES.find((o) => o.value === m)?.label ?? m))],
              ["Primary category", categoryPathText(l.primaryCategory, l.otherBusinessType)],
              ["Extra categories", list(l.extraCategories.map((c) => categoryPathText(c, l.extraOtherTypes?.[c.id])))],
            ]} />
            <Section title="Address, pin & service area" anchor="location" rows={[
              ["City", `${l.address.cityName}, ${l.address.countryName}`],
              ["Area", l.address.area], ["Street", l.address.street], ["Landmark", l.address.landmark],
              ["Map pin", l.address.pin ? `${l.address.pin.lat.toFixed(5)}, ${l.address.pin.lng.toFixed(5)}` : undefined],
              ["Service area", serviceAreaText(l.serviceArea, l.address)],
              ["How you serve other places", list(l.serviceDeclaration?.map((d) => (d === "ON_SITE" ? "On-site at the customer" : d === "DELIVERY" ? "Delivery" : "Online")))],
            ]} />
            <Section title="Contact" anchor="contact" rows={[
              ["Phone", l.contact.primaryPhone && `${formatPhone(l.contact.primaryPhone.e164)}${l.contact.primaryPhone.verified ? "" : " · Not confirmed"}`],
              ["Email", l.contact.email && `${l.contact.email.address}${l.contact.email.verified ? "" : " · Not confirmed"}`],
              ["WhatsApp", l.contact.whatsapp && formatPhone(l.contact.whatsapp)],
              ["Extra numbers", list(l.contact.extraPhones?.map((p) => `${p.label}: ${formatPhone(p.e164)}${p.verified ? "" : " · Not confirmed"}`))],
            ]} />
            <Section title="Products" anchor="products" rows={[["Products", list(l.products)]]} />
            <Section title="Hours" anchor="hours" rows={[["Opening hours", hoursText(l)]]} />
            <Section title="Description & languages" anchor="about" rows={[["Description", l.description && <span className="whitespace-pre-line">{l.description}</span>], ["Languages", list(l.languages)]]} />
            <Section title="Photos" anchor="photos" rows={[["Logo", l.logoUrl ? "Added" : undefined], ["Cover", l.coverUrl ? "Added" : undefined], ["Gallery", l.photos.length ? `${l.photos.length} photos` : undefined], ["Albums", list(l.albums)]]} />
            <Section title="Price, amenities & profile" anchor="profile" rows={[
              ["Price range", PRICE_RANGES.find((p) => p.value === l.priceRange)?.label], ["Amenities", list(l.amenities)],
              ["What you offer", list(l.offeringTypes)], ["How you work", list(l.workModes)], ["Legal structure", l.legalStructure], ["Who you sell to", list(l.sellsTo)],
              ["Year established", l.yearEstablished?.toString()], ["Employees", l.employees],
            ]} />
            <Section title="Links & FAQs" anchor="links" rows={[["Links", list(l.links.map((x) => x.label ?? x.url))], ["FAQs", l.faqs.length ? `${l.faqs.length} questions` : undefined]]} />
          </div>
        )}
      </QueryBoundary>
    </>
  );
}
