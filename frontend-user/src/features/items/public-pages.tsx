import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { itemService } from "@/services/item.service";
import type { SharedItemKind } from "@/types/item";
import { ItemDetailView } from "./item-detail";
import { ItemsBrowse } from "./items-browse";

/** Each feature has its own tab and its own address (Rule 5.1.1). TODO(spec): the specs define no URLs; these are working choices. */
export const ITEM_PAGES: Record<SharedItemKind, { base: string; plain: string; accent: string; before: string; description: string; missing: string; createHref: string; createLabel: string }> = {
  OFFER: { base: "/offers", plain: "Offers", before: "", accent: "Offers near you", description: "Deals and discounts from local businesses, shown for the days the business chose.", missing: "Offer not found", createHref: "/account/business/offers/new", createLabel: "Post an offer" },
  EVENT: { base: "/events", plain: "Events", before: "", accent: "Events near you", description: "Workshops, openings, fairs and meetups from local businesses.", missing: "Event not found", createHref: "/account/business/events/new", createLabel: "Post an event" },
  OPPORTUNITY: { base: "/opportunities", plain: "Business opportunities", before: "", accent: "Business opportunities", description: "Franchises, dealerships, partnerships and businesses for sale.", missing: "Opportunity not found", createHref: "/account/business/items/new?kind=OPPORTUNITY", createLabel: "Post an opportunity" },
};

export function itemsIndexMetadata(kind: SharedItemKind): Metadata {
  const c = ITEM_PAGES[kind];
  return { title: c.accent, description: c.description, alternates: { canonical: c.base } };
}

export function ItemsIndexPage({ kind }: { kind: SharedItemKind }) {
  const c = ITEM_PAGES[kind];
  return (
    <div className="container-page py-8">
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: c.plain }]}
        title={c.accent}
        description={c.description}
        actions={<ButtonLink href={c.createHref}>{c.createLabel}</ButtonLink>}
      />
      <ItemsBrowse kind={kind} hrefBase={c.base} />
    </div>
  );
}

async function load(kind: SharedItemKind, id: string) {
  try {
    return await itemService.publicItem(kind, id);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 410)) return null;
    throw e;
  }
}

export async function itemDetailMetadata(kind: SharedItemKind, id: string): Promise<Metadata> {
  const data = await load(kind, id);
  if (!data) return { title: ITEM_PAGES[kind].missing, robots: { index: false } };
  return { title: data.item.title, description: data.item.description?.slice(0, 155), alternates: { canonical: `${ITEM_PAGES[kind].base}/${data.item.id}` } };
}

export async function ItemDetailPage({ kind, id }: { kind: SharedItemKind; id: string }) {
  const data = await load(kind, id);
  if (!data) notFound();
  return (
    <div className="container-page py-8">
      <ItemDetailView data={data} hrefBase={ITEM_PAGES[kind].base} />
    </div>
  );
}
