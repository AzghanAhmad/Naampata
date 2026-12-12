"use client";

import { useEffect, useState } from "react";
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
  const [os, setOs] = useState<"ios" | "android" | "other">("other");
  useEffect(() => {
    const ua = navigator.userAgent;
    setOs(/iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "other");
  }, []);
  const { appStoreUrl, playStoreUrl } = env;
  // iOS -> App Store, Android -> Play; on a computer both stores are offered when both are set.
  const primaryUrl = os === "ios" ? appStoreUrl || playStoreUrl : os === "android" ? playStoreUrl || appStoreUrl : appStoreUrl || playStoreUrl;
  const secondaryUrl = os === "other" && appStoreUrl && playStoreUrl ? playStoreUrl : "";

  return (
    <div id="app" className="mt-6 scroll-mt-24">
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
        {primaryUrl ? (
          <ButtonLink href={primaryUrl} size="lg" external>
            {secondaryUrl ? "Buy in the NAAMPATA app (App Store)" : "Buy in the NAAMPATA app"}
          </ButtonLink>
        ) : (
          // No store link configured yet: the button stays visible and points to this section until NEXT_PUBLIC_APP_STORE_URL / NEXT_PUBLIC_PLAY_STORE_URL are set.
          <ButtonLink href="/business#app" size="lg">Buy in the NAAMPATA app</ButtonLink>
        )}
        {secondaryUrl ? <ButtonLink href={secondaryUrl} size="lg" variant="outline" external>Google Play</ButtonLink> : null}
        <Link href="/login" className="text-sm font-medium underline">Sign in</Link>
      </div>
      {!primaryUrl ? <p className="mt-2 text-center text-caption">The app store link is added here when the app is published. Buying is only done in the app.</p> : null}
      <p className="mt-3 text-center text-caption">NAAMPATA never asks for card details anywhere.</p>
      <p className="mt-2 text-center text-caption">
        <Link href={legalHref("terms")} className="underline">Terms of Service</Link> · <Link href={legalHref("privacy")} className="underline">Privacy Policy</Link> · <Link href="/refunds" className="underline">Refunds</Link>
      </p>
    </div>
  );
}
