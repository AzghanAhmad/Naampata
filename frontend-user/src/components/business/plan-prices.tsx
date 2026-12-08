"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Badge, ButtonLink } from "@/components/ui";
import { env } from "@/config/env";
import { planService } from "@/services/plan.service";
import { usePlaceStore } from "@/stores/place.store";
import { useAuthStore } from "@/stores/auth.store";
import { formatMoney } from "@/lib/format";
import { LEGAL_PAGES } from "@/constants/legal";

const legalHref = (slug: string) => `/${LEGAL_PAGES.find((p) => p.slug === slug)?.slug ?? slug}`;

/**
 * Paid Plan prices from the saved store copy for the visitor's chosen country (SP 4.2.3). Never typed by hand.
 * No saved copy: no price, only the closing line. Web never takes payment: the button points to the app.
 */
export function PlanPrices() {
  const placeCountry = usePlaceStore((s) => s.place.countryCode);
  const accountCountry = useAuthStore((s) => s.user?.countryCode ?? "");
  const country = placeCountry || accountCountry;
  const pricing = useQuery({ queryKey: ["plan-prices", country], queryFn: () => planService.pricing(country), enabled: Boolean(country) });
  const monthly = pricing.data?.prices?.find((p) => p.period === "MONTHLY");
  const yearly = pricing.data?.prices?.find((p) => p.period === "YEARLY");
  const percent = pricing.data?.savePercent;
  const appUrl = env.appStoreUrl || env.playStoreUrl;

  return (
    <div className="mt-6">
      {monthly && yearly ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-5 text-center shadow-card">
            <p className="text-meta">Paid Plan · Monthly</p>
            <p className="mt-1 text-3xl font-semibold">{formatMoney(monthly.amount, monthly.currency)}<span className="text-base font-normal text-muted"> / month</span></p>
          </div>
          <div className="rounded-2xl border-2 border-brand-500 bg-surface p-5 text-center shadow-card">
            <p className="text-meta">Paid Plan · Yearly</p>
            <p className="mt-1 text-3xl font-semibold">{formatMoney(yearly.amount, yearly.currency)}<span className="text-base font-normal text-muted"> / year</span></p>
            <p className="mt-1 text-meta">{formatMoney(yearly.amount / 12, yearly.currency)} / month, billed yearly</p>
            {percent ? <Badge tone="brand" className="mt-2 text-xs">Save {percent}%</Badge> : null}
          </div>
        </div>
      ) : null}
      <p className="mt-3 text-center text-caption">Final price is confirmed in the app.</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {appUrl ? (
          <ButtonLink href={appUrl} size="lg" variant="outline" external>Buy in the NAAMPATA app</ButtonLink>
        ) : (
          <span className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-muted" aria-disabled="true">Available in the NAAMPATA app</span>
        )}
        <Link href="/login" className="text-sm font-medium underline">Sign in</Link>
      </div>
      <p className="mt-3 text-center text-caption">NAAMPATA never asks for card details anywhere.</p>
      <p className="mt-2 text-center text-caption">
        <Link href={legalHref("terms")} className="underline">Terms of Service</Link> · <Link href={legalHref("privacy")} className="underline">Privacy Policy</Link> · <Link href="/refunds" className="underline">Refunds</Link>
      </p>
    </div>
  );
}
