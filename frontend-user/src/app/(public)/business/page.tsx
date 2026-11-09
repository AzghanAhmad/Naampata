import { BarChart3, Megaphone, Search, Store } from "lucide-react";
import { ButtonLink, Badge } from "@/components/ui";
import { PlanComparison } from "@/components/business/plan-table";
import { planService } from "@/services/plan.service";
import { formatMoney } from "@/lib/format";

export const metadata = {
  title: "List your business",
  description: "List your business on NAAMPATA for free. Reach people searching nearby and post offers, events and auctions.",
  alternates: { canonical: "/business" },
};

const BENEFITS = [
  { icon: <Search className="h-5 w-5" />, title: "Be found nearby", text: "Appear when people search your area, category and products." },
  { icon: <Store className="h-5 w-5" />, title: "A complete profile", text: "Hours, photos, products, contact buttons and reviews on one page." },
  { icon: <Megaphone className="h-5 w-5" />, title: "Offers, events, auctions", text: "Post items and show them for the days you choose." },
  { icon: <BarChart3 className="h-5 w-5" />, title: "Simple numbers", text: "See views, saves, shares and contacts for your listing." },
];

/** Plan contents with saved-copy prices; the button never says "Buy" (PRD-02, SP). */
export default async function ForBusinessPage() {
  // Global prices; the app confirms the local store price (SP).
  const pricing = await planService.pricing("");
  const monthly = pricing.prices?.find((p) => p.period === "MONTHLY");
  const yearly = pricing.prices?.find((p) => p.period === "YEARLY");

  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page grid gap-10 py-16 lg:grid-cols-2 lg:items-center">
          <div>
            <Badge tone="brand">For businesses</Badge>
            <h1 className="animate-rise mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">Get your business in front of local customers</h1>
            <p className="animate-rise rise-delay-1 mt-4 max-w-lg text-lg text-slate-300">Listing is free. Upgrade to the Paid Plan when you want more room for photos, products and categories.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/account/business/new" size="lg">List your business</ButtonLink>
              <ButtonLink href="/how-it-works" size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">How it works</ButtonLink>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className="hover-pop rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">{b.icon}</div>
                <h2 className="mt-3 font-semibold">{b.title}</h2>
                <p className="mt-1 text-sm text-slate-300">{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-section-title text-center">Free and Paid</h2>
          {pricing.prices && monthly && yearly ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface p-5 text-center shadow-card">
                <p className="text-meta">Paid Plan · Monthly</p>
                <p className="mt-1 text-3xl font-semibold">{formatMoney(monthly.amount, monthly.currency)}<span className="text-base font-normal text-muted"> / month</span></p>
              </div>
              <div className="rounded-2xl border-2 border-brand-500 bg-surface p-5 text-center shadow-card">
                <p className="text-meta">Paid Plan · Yearly <Badge tone="brand" className="ml-1">Save 16%</Badge></p>
                <p className="mt-1 text-3xl font-semibold">{formatMoney(yearly.amount, yearly.currency)}<span className="text-base font-normal text-muted"> / year</span></p>
              </div>
            </div>
          ) : null}
          <p className="mt-3 text-center text-caption">Final price is confirmed in the app.</p>
          <div className="mt-8"><PlanComparison /></div>
          <div className="mt-8 flex justify-center"><ButtonLink href="/account/business/new" size="lg">List your business</ButtonLink></div>
        </div>
      </section>
    </>
  );
}
