"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, CardBody, CardHeader, CardSkeleton, ConfirmDialog, ErrorState, Notice, Tabs } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate, formatMoney } from "@/lib/format";
import type { BillingPeriod, Subscription } from "@/types/plan";
import { useAuthStore } from "@/stores/auth.store";
import { useMyListing, usePlanData, useSwitchPlan } from "../hooks/use-business";
import { PlanComparison } from "@/components/business/plan-table";

const STORE = { APPLE: "App Store", GOOGLE: "Google Play" } as const;

function Billing({ sub }: { sub: Subscription }) {
  const ends = sub.renewalOff;
  return (
    <Card>
      <CardHeader title="Billing" />
      <CardBody className="space-y-4 text-sm">
        {/* SP 4.4 row 4 and SP 3.7: only during grace. */}
        {sub.state === "GRACE" && (
          <Notice tone="warning" title="Your last payment failed">
            {sub.graceReason ?? "The store couldn't renew your plan."} Your cover continues until {sub.graceEndsAt ? formatDate(sub.graceEndsAt) : "the grace period ends"}. Open the payment settings in {sub.store ? STORE[sub.store] : "the store"} on your phone to fix payment.
            {/* TODO(spec): Fix Payment deep link into the store's payment settings is app-only. */}
          </Notice>
        )}
        {sub.priceChange && (
          <Notice tone="info" title="Price change">
            Your plan price changes to {sub.priceChange.newPrice} from {formatDate(sub.priceChange.from)}.{sub.priceChange.needsConsent && ` Accept the new price in ${sub.store ? STORE[sub.store] : "the store"}, or your plan ends on that date.`}
          </Notice>
        )}
        {sub.state === "NONE" ? <p className="text-muted">No subscription.</p> : (
          <dl className="grid gap-2 sm:grid-cols-[160px_1fr]">
            {sub.state === "LAPSED" ? <><dt className="text-muted">Plan</dt><dd>Lapsed — your listing is on Free</dd></> : (
              <><dt className="text-muted">Plan</dt><dd>Paid Plan{sub.period ? ` — ${sub.period === "YEARLY" ? "Yearly" : "Monthly"}` : ""}{sub.store ? ` · bought in ${STORE[sub.store]}` : ""}</dd></>
            )}
            <dt className="text-muted">Listing</dt><dd>{sub.listingName ?? "No listing yet"}</dd>
            {sub.renewsAt && sub.state !== "LAPSED" && (
              <><dt className="text-muted">{ends ? "Ends" : "Renewal"}</dt><dd>{ends ? `Ends on ${formatDate(sub.renewsAt)}. It will not renew.` : `${formatDate(sub.renewsAt)}${sub.price ? ` · ${formatMoney(sub.price.amount, sub.price.currency)}` : ""}`}</dd></>
            )}
          </dl>
        )}
        {sub.store && (
          <Notice tone="info" title="Manage or cancel">
            Your subscription is billed by {STORE[sub.store]}. To change or cancel it, open {sub.store === "APPLE" ? "Settings › Apple ID › Subscriptions on your iPhone" : "Google Play › Payments & subscriptions on your phone"}. Cover runs to the end of the period you have paid for, then your listing drops to Free and stays Live.
            {/* TODO(spec): the exact cancel line is Rulebook 2.3.13. */}
          </Notice>
        )}
        <div>
          <p className="mb-2 font-medium">Purchase history</p>
          {sub.purchases.length === 0 ? <p className="text-muted">No purchases yet.</p> : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {sub.purchases.map((p) => <li key={p.id} className="flex justify-between gap-3 px-4 py-2.5"><span>{p.product}</span><span className="text-muted">{formatDate(p.date)} · {STORE[p.store]}</span></li>)}
            </ul>
          )}
          <p className="mt-2 text-caption">Receipts and invoices come from the store.</p>
        </div>
      </CardBody>
    </Card>
  );
}

export function PlanView() {
  const country = useAuthStore((s) => s.user?.countryCode ?? "");
  const listing = useMyListing();
  const { pricing, subscription } = usePlanData(country);
  const [period, setPeriod] = useState<BillingPeriod>("MONTHLY");
  const [confirming, setConfirming] = useState(false);
  const switchPlan = useSwitchPlan();
  const target = listing.data?.plan === "PAID" ? "FREE" : "PAID";
  const price = pricing.data?.prices?.find((p) => p.period === period);
  const current = listing.data?.plan;
  const sub = subscription.data;
  const subPeriod = sub && (sub.state === "ACTIVE" || sub.state === "GRACE") ? sub.period : undefined;
  return (
    <>
      <PageHeader title="Plan" description="Paid buys more tools and more ways to be found, never a higher place in search." />
      <div className="space-y-6">
        <Card>
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Tabs variant="pill" items={[{ value: "MONTHLY" as const, label: "Monthly" }, { value: "YEARLY" as const, label: <>Yearly{pricing.data?.savePercent ? <> <Badge tone="brand">Save {pricing.data.savePercent}%</Badge></> : null}</> }]} value={period} onChange={setPeriod} />
              {subPeriod ? <Badge tone="brand">{subPeriod === period ? "Current plan" : `Current plan: ${subPeriod === "YEARLY" ? "Yearly" : "Monthly"}`}</Badge> : current && <Badge tone="neutral">Current plan: Free</Badge>}
            </div>
            {sub?.duplicateStore && <Notice tone="warning">This listing already has an active plan in {STORE[sub.duplicateStore]}. Cancel one in that store&apos;s settings to avoid paying twice.</Notice>}
            {pricing.isPending ? <CardSkeleton lines={1} /> : (
              <div>
                {/* SP 4.2.4: the billed amount is the largest figure; the monthly equivalent is smaller and below. SP 4.2.3: no saved price, no price. */}
                {price && <p className="text-3xl font-semibold">{formatMoney(price.amount, price.currency)} <span className="text-base font-normal text-muted">/ {period === "YEARLY" ? "year" : "month"}</span></p>}
                {price && period === "YEARLY" && <p className="mt-1 text-meta">{formatMoney(price.amount / 12, price.currency)} / month, billed yearly</p>}
                <p className="mt-1 text-meta">Final price is confirmed in the app.</p>
                {/* TODO(spec): when the App Store and Google Play prices differ, show both, each named (SP 4.2.3). */}
              </div>
            )}
            <PlanComparison />
            {listing.data && (
              <div className="space-y-2">
                <p className="text-sm">Your plan: <strong>{listing.data.plan === "PAID" ? "Paid" : "Free"}</strong></p>
                <Button variant="navy" onClick={() => setConfirming(true)} loading={switchPlan.isPending}>
                  {target === "PAID" ? "Switch to the Paid plan" : "Switch to the Free plan"}
                </Button>
                <p className="text-caption">Switching is free for now and takes effect at once. Your listing stays Live either way.</p>
              </div>
            )}
            <ConfirmDialog
              open={confirming}
              onClose={() => setConfirming(false)}
              loading={switchPlan.isPending}
              title={target === "PAID" ? "Switch to the Paid plan?" : "Switch to the Free plan?"}
              description={target === "PAID" ? "You will get the Paid plan features straight away. No payment is taken." : "Paid-only features stop at once. Your listing stays Live."}
              confirmLabel={target === "PAID" ? "Yes, switch to Paid" : "Yes, switch to Free"}
              onConfirm={() => switchPlan.mutate(target, { onSettled: () => setConfirming(false) })}
            />
          </CardBody>
        </Card>
        <p className="text-caption"><Link href="/terms" className="underline">Terms of Service</Link> · <Link href="/privacy" className="underline">Privacy Policy</Link> · <Link href="/refunds" className="underline">Refunds</Link></p>
        {subscription.isPending ? <CardSkeleton lines={4} /> : subscription.isError ? <ErrorState onRetry={() => subscription.refetch()} /> : <Billing sub={subscription.data} />}
      </div>
    </>
  );
}
