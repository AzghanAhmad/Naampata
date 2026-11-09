"use client";

import Link from "next/link";
import { Bell, CheckCircle2, Circle, ImagePlus, MapPin, Megaphone, PenSquare, Shapes, Star } from "lucide-react";
import { Button, ButtonLink, Card, CardBody, CardHeader, CardSkeleton, EmptyState, Notice } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatRelative } from "@/lib/format";
import { businessService, type OwnerListing } from "@/services/business.service";
import { useAppeal, useLeads, useListingAction, useListingLifecycle, useMyListing, useOwnerReviews, useResponseStats } from "../hooks/use-business";
import { needsPin } from "../lib/listing-helpers";
import { profileStrength } from "../lib/profile-strength";
import { QueryBoundary, StatTile } from "../components/primitives";
import { StatTotals } from "../components/stat-totals";
import { AreaQuestion } from "../wizard/after-publish";
import { categoryPathText } from "../editor/category-form";

function StrengthCard({ listing }: { listing: OwnerListing }) {
  const { percent, items } = profileStrength(listing);
  const missing = items.filter((i) => !i.filled);
  return (
    <Card>
      <CardHeader title="Profile Strength" description="Only you see this. A checklist of the optional steps still empty." />
      <CardBody className="space-y-4">
        <div>
          <div className="flex justify-between text-sm"><span className="font-medium">{percent}% complete</span><span className="text-muted">{items.length - missing.length}/{items.length} steps</span></div>
          <div className="mt-2 h-2.5 rounded-full bg-navy-50" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile Strength">
            <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
        {missing.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> Every step is filled.</p>
        ) : (
          <ul className="divide-y divide-line">
            {missing.map((m) => (
              <li key={m.step} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex items-start gap-2.5">
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" aria-hidden />
                  <span><span className="block text-sm font-medium">{m.label}</span><span className="text-caption">{m.why}</span></span>
                </span>
                <Link href={`/account/business/listing/edit#${m.anchor}`} className="text-sm font-medium text-brand-700 hover:underline">Add</Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

/** BL 4.3.12.4: in-app only, newest first, stays until the owner acts. */
function SwitchCards({ l }: { l: OwnerListing }) {
  const act = useListingAction<{ id: string; accept: boolean }>((id, a) => businessService.answerSwitchCard(id, a.id, a.accept));
  if (!l.switchCards?.length) return null;
  return (
    <div className="space-y-3">
      {[...l.switchCards].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((c) => (
        <Notice
          key={c.id}
          tone="brand"
          title={`A category that fits you now exists: ${c.newCategory.path.join(" › ")}. Switch from Other?`}
          action={
            <div className="flex gap-2">
              <Button size="sm" loading={act.isPending && act.variables?.id === c.id && act.variables.accept} onClick={() => act.mutate({ id: c.id, accept: true })}>Switch</Button>
              <Button size="sm" variant="ghost" onClick={() => act.mutate({ id: c.id, accept: false })}>No thanks</Button>
            </div>
          }
        >
          <span className="inline-flex items-center gap-1.5"><Shapes className="h-4 w-4" aria-hidden />Currently filed as {categoryPathText(l.extraCategories.find((x) => x.id === c.otherCategoryId) ?? l.primaryCategory, l.extraOtherTypes?.[c.otherCategoryId] ?? l.otherBusinessType)}</span>
        </Notice>
      ))}
    </div>
  );
}

/** BL 5.2: what the dashboard shows for each state. */
function StateBanner({ l }: { l: OwnerListing }) {
  const { setActive } = useListingLifecycle();
  const appeal = useAppeal();
  if (l.state === "PENDING")
    return (
      <Notice tone="warning" title={l.pendingReason ? `${l.pendingReason.field}: needs a fix` : "Your listing is being checked"} action={l.pendingReason && <ButtonLink href="/account/business/listing/edit" size="sm">Fix it</ButtonLink>}>
        {l.pendingReason?.message ?? "It goes live as soon as the check finishes."}
      </Notice>
    );
  if (l.state === "DEACTIVATED")
    return <Notice tone="info" title="Your listing is deactivated" action={<Button size="sm" variant="navy" loading={setActive.isPending} onClick={() => setActive.mutate(true)}>Switch back on</Button>}>It is hidden from customers until you switch it back on.</Notice>;
  if (l.state === "SUSPENDED")
    return (
      <Notice tone="danger" title="Your listing is suspended" action={!l.suspension?.appealed && <Button size="sm" variant="outline" loading={appeal.isPending} onClick={() => appeal.mutate()}>Appeal</Button>}>
        {l.suspension?.reason ?? "It is hidden from customers."} {l.suspension?.appealed && "Your appeal is being decided."} Your listing is read-only until the case closes.
      </Notice>
    );
  if (l.state === "DORMANT") return <Notice tone="info" title="Your listing was dormant">Signing in restores it instantly.</Notice>;
  return null;
}

function ResponseCard() {
  const q = useResponseStats();
  if (q.isPending) return <CardSkeleton lines={1} />;
  if (q.isError) return null;
  const { medianMinutes, ratePercent } = q.data;
  return (
    <div className="grid grid-cols-2 gap-3">
      {/* BL 9.26.4: below 5 leads no figure is shown at all. */}
      <StatTile label="Response time" value={medianMinutes === null ? "—" : `${medianMinutes} min`} hint="Public · last 30 days" />
      <StatTile label="Response rate" value={ratePercent === null ? "—" : `${ratePercent}%`} hint="Private to you · last 30 days" />
    </div>
  );
}

function RecentActivity() {
  const reviews = useOwnerReviews();
  const leads = useLeads("NEW");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Recent reviews" action={<ButtonLink href="/account/business/reviews" variant="ghost" size="sm">All reviews</ButtonLink>} />
        <CardBody>
          {reviews.isPending ? <CardSkeleton lines={2} /> : !reviews.data?.length ? <EmptyState icon={<Star className="h-6 w-6" />} title="No reviews yet" className="py-6" /> : (
            <ul className="space-y-3">
              {reviews.data.slice(0, 3).map((r) => (
                <li key={r.id} className="text-sm">
                  <span className="font-medium">{r.authorName}</span> · <span className="text-brand-700">{"★".repeat(r.stars)}</span>
                  <span className="ml-2 text-caption">{formatRelative(r.createdAt)}</span>
                  {r.text && <p className="line-clamp-2 text-muted" dir="auto">{r.text}</p>}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="New requests" action={<ButtonLink href="/account/business/requests" variant="ghost" size="sm">All requests</ButtonLink>} />
        <CardBody>
          {leads.isPending ? <CardSkeleton lines={2} /> : !leads.data?.length ? <EmptyState title="No new requests" className="py-6" /> : (
            <ul className="space-y-3">
              {leads.data.slice(0, 3).map((r) => (
                <li key={r.id} className="text-sm"><span className="font-medium">{r.title}</span><span className="ml-2 text-caption">{formatRelative(r.createdAt)}</span></li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/** BL 5.2.1 Overview: state, Profile Strength, area card, pin banner, products prompt and Switch? cards. */
function Overview({ l }: { l: OwnerListing }) {
  const unconfirmed = [
    l.contact.primaryPhone && !l.contact.primaryPhone.verified && "primary phone",
    l.contact.email && !l.contact.email.verified && "business email",
    l.contact.whatsapp && l.contact.whatsapp !== l.contact.primaryPhone?.e164 && !l.contact.whatsappVerified && "WhatsApp number",
    ...(l.contact.extraPhones ?? []).filter((p) => !p.verified).map((p) => `${p.label} number`),
  ].filter(Boolean) as string[];
  const readOnly = l.state === "SUSPENDED";
  return (
    <div className="space-y-6">
      <StateBanner l={l} />
      {l.notices?.map((n) => (
        <Notice key={n.id} tone="info" title={n.title}><span className="inline-flex items-center gap-1.5 text-caption"><Bell className="h-3.5 w-3.5" aria-hidden />{n.detail ?? formatRelative(n.at)}</span></Notice>
      ))}
      {!readOnly && <SwitchCards l={l} />}
      {needsPin(l.operatingModes) && !l.address.pin && (
        <Notice tone="brand" title="Add your exact location so nearby customers can find you." action={<ButtonLink href="/account/business/listing/edit#location" size="sm"><MapPin className="h-4 w-4" />Add pin</ButtonLink>} />
      )}
      {unconfirmed.length > 0 && (
        <Notice tone="warning" title="Not confirmed" action={<ButtonLink href="/account/business/listing/edit#contact" size="sm" variant="outline">Send code</ButtonLink>}>
          Your {unconfirmed.join(", ")} {unconfirmed.length === 1 ? "is" : "are"} not shown to customers until confirmed by a code.
        </Notice>
      )}
      {l.droppedToFree && (
        <Notice tone="info" title="Your listing is on the Free plan">
          Extra photos, products, links, FAQs and albums are hidden, not deleted. The first 3 photos and the 5 oldest products show; you can change which. Everything returns with the Paid plan.
        </Notice>
      )}
      {l.products.length === 0 && (
        <Notice tone="info" title="What products do you sell?" action={<ButtonLink href="/account/business/listing/edit#products" size="sm" variant="outline">Add products</ButtonLink>}>Customers search for what you sell.</Notice>
      )}
      {l.photos.length === 0 && (
        <Notice tone="info" title="Add photos — listings with photos get more calls" action={<ButtonLink href="/account/business/listing/edit#photos" size="sm" variant="outline"><ImagePlus className="h-4 w-4" />Add photos</ButtonLink>} />
      )}
      {!l.address.street && (
        <Notice tone="info">Add your street address. <Link className="font-medium underline" href="/account/business/listing/edit#location">Add it</Link></Notice>
      )}
      <Card>
        <CardHeader title="Your numbers" />
        <CardBody className="space-y-4"><StatTotals /><ResponseCard /></CardBody>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <StrengthCard listing={l} />
        <div className="space-y-6">
          <Card>
            <CardHeader title="Area" />
            <CardBody className="space-y-2 text-sm">
              {l.areaQuestion && !readOnly ? (
                <AreaQuestion question={l.areaQuestion} notNow onDone={() => undefined} />
              ) : (
                <>
                  <p className="font-medium">{[l.address.area, l.address.cityName].filter(Boolean).join(", ")}</p>
                  <p className="text-muted">{l.address.countryName}</p>
                  {!l.address.area && <Link className="inline-block font-medium text-brand-700 hover:underline" href="/account/business/listing/edit#location">Add your area</Link>}
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="grid gap-2">
              <ButtonLink href="/account/business/listing/edit" variant="outline"><PenSquare className="h-4 w-4" />Edit listing</ButtonLink>
              <ButtonLink href="/account/business/items/new?kind=OFFER" variant="outline"><Megaphone className="h-4 w-4" />Create an offer</ButtonLink>
              <ButtonLink href="/account/business/reviews" variant="outline"><Star className="h-4 w-4" />Reply to reviews</ButtonLink>
            </CardBody>
          </Card>
        </div>
      </div>
      <RecentActivity />
    </div>
  );
}

export function DashboardView() {
  const q = useMyListing();
  return (
    <>
      <PageHeader title="Overview" description="Your listing at a glance." />
      <QueryBoundary query={q}>{(l) => <Overview l={l} />}</QueryBoundary>
    </>
  );
}
