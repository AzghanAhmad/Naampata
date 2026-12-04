import Link from "next/link";
import { ClipboardPlus, MessageSquare, Search, Star, Store } from "lucide-react";
import { SearchBox } from "@/components/search/search-box";
import { PlaceSelector } from "@/components/search/place-selector";
import { ListingCard } from "@/components/business/listing-card";
import { ButtonLink, Reveal } from "@/components/ui";
import { IntroHero } from "@/features/home/intro-hero";
import { HeroCarousel, PromoCards } from "@/features/home/hero";
import { PromoPopup, SideTabs } from "@/features/home/floating-promos";
import { STATS, TRENDING, q } from "@/constants/browse";
import { categoryService } from "@/services/category.service";
import { categoryIcon } from "@/lib/category-icons";
import { categoryHref, homeTiles, topLevel } from "@/lib/category-tiles";
import { listingService } from "@/services/listing.service";
import { itemService } from "@/services/item.service";
import { ItemCard } from "@/features/items/item-card";
import { ITEM_SORTS } from "@/types/item";

export const metadata = { alternates: { canonical: "/" } };

const STEPS = [
  { n: "01", icon: <Search className="h-6 w-6" />, title: "Search your area", text: "Choose a city or region, then search for a shop, service or product." },
  { n: "02", icon: <MessageSquare className="h-6 w-6" />, title: "Contact directly", text: "Call, WhatsApp, email or chat with the business. NAAMPATA takes no cut." },
  { n: "03", icon: <Star className="h-6 w-6" />, title: "Share your experience", text: "Leave a review to help other people choose well." },
];

/**
 * Home: introduction, then search, the highlights banner, category tiles and a few ways in.
 * No location prompt on load and no city guessed from the IP address (PRD-02).
 */
export default async function HomePage() {
  const [allCategories, featured, events] = await Promise.all([
    // The same category list (GET /categories) every other screen uses.
    categoryService.all().catch(() => []),
    // A failing featured call must never take the home page down either.
    listingService.featured(4).catch(() => []),
    // A failing events call must never take the home page down.
    itemService.browseItems("EVENT", { sort: ITEM_SORTS.EVENT.default, viewerZone: "UTC", reach: "ALL" }).catch(() => null),
  ]);
  const upcoming = events?.items.slice(0, 3) ?? [];
  const offers = await itemService.browseItems("OFFER", { sort: ITEM_SORTS.OFFER.default, viewerZone: "UTC", reach: "ALL" }).catch(() => null);
  const latestOffers = offers?.items.slice(0, 3) ?? [];
  return (
    <>
      <SideTabs />
      <PromoPopup />
      <IntroHero />

      <section id="explore" className="container-page scroll-mt-20 pt-12 pb-6">
        <h2 className="text-3xl font-black tracking-tighter text-navy-900 sm:text-4xl">
          Search across <span className="text-brand-500">10,000+</span> <span className="text-info">Businesses &amp; Services</span>
        </h2>
        <div className="relative z-20 mt-5 flex max-w-3xl flex-col gap-3 sm:flex-row">
          <PlaceSelector className="h-12 shrink-0 sm:w-56" />
          <SearchBox className="flex-1" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Trending:</span>
          {TRENDING.map((t) => (
            <Link key={t} href={q(t)} className="rounded-full border border-line bg-surface px-3 py-1 hover:border-brand-500 hover:text-brand-700">{t}</Link>
          ))}
        </div>
      </section>

      <section className="container-page grid gap-4 py-4 lg:grid-cols-[1.45fr_1fr]">
        <HeroCarousel />
        <PromoCards categories={topLevel(allCategories).slice(0, 4)} />
      </section>

      <section aria-labelledby="cats" className="container-page py-10">
        <h2 id="cats" className="sr-only">Popular categories</h2>
        <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5 lg:grid-cols-10">
          {homeTiles(allCategories, 20).map((c, i) => {
            const Icon = categoryIcon(c.name);
            return (
              <Reveal key={c.id} as="li" delay={(i % 10) * 40}>
                <Link href={categoryHref(c)} className="group flex flex-col items-center gap-2 text-center">
                  <span className="hover-pop flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-surface text-navy-700 shadow-card group-hover:text-brand-600"><Icon className="h-7 w-7" /></span>
                  <span className="text-sm leading-tight font-medium text-ink">{c.name}</span>
                </Link>
              </Reveal>
            );
          })}
        </ul>
        <div className="mt-8 text-center"><ButtonLink href="/search" variant="outline">Browse all categories</ButtonLink></div>
      </section>

      {featured.length > 0 && (
        <section aria-labelledby="featured" className="container-page py-8">
          <div className="flex items-end justify-between gap-4">
            <h2 id="featured" className="text-2xl font-black tracking-tighter text-navy-900">Popular near <span className="text-brand-500">you</span></h2>
            <Link href="/search" className="text-sm font-semibold text-brand-600 hover:underline">See all</Link>
          </div>
          <ul className="mt-5 grid gap-3 lg:grid-cols-2">
            {featured.map((l) => <li key={l.id}><ListingCard listing={l} /></li>)}
          </ul>
        </section>
      )}

      {latestOffers.length > 0 && (
        <section aria-labelledby="offers" className="container-page py-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-brand-600 uppercase">Save more</p>
              <h2 id="offers" className="mt-1 text-2xl font-black tracking-tighter text-navy-900">Latest <span className="text-brand-500">offers</span></h2>
            </div>
            <Link href="/offers" className="text-sm font-semibold text-brand-600 hover:underline">See all offers</Link>
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {latestOffers.map((c) => (
              <li key={c.id}><ItemCard card={c} href={`/offers/${c.id}`} /></li>
            ))}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section aria-labelledby="events" className="container-page py-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-brand-600 uppercase">What&apos;s on</p>
              <h2 id="events" className="mt-1 text-2xl font-black tracking-tighter text-navy-900">Upcoming <span className="text-brand-500">events</span></h2>
            </div>
            <Link href="/events" className="text-sm font-semibold text-brand-600 hover:underline">See all events</Link>
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((c) => (
              <li key={c.id}><ItemCard card={c} href={`/events/${c.id}`} /></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="NAAMPATA in numbers" className="container-page py-12">
        <Reveal className="relative overflow-hidden rounded-[40px] bg-navy-900 px-6 py-12 text-white sm:px-12">
          <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full border-[36px] border-brand-500/15" aria-hidden />
          <div className="pointer-events-none absolute -bottom-28 -left-10 h-72 w-72 rounded-full bg-brand-500/10 blur-2xl" aria-hidden />
          <dl className="relative grid grid-cols-2 gap-y-10 sm:grid-cols-4 sm:divide-x sm:divide-white/10">
            {STATS.map((s) => (
              <div key={s.label} className="flex flex-col-reverse gap-2 px-4 text-center">
                <dt className="text-sm font-medium tracking-wide text-slate-300">{s.label}</dt>
                <dd className="text-4xl font-black tracking-tighter text-brand-500 sm:text-5xl">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>

      <section aria-labelledby="how" className="relative overflow-hidden bg-gradient-to-b from-white to-navy-50/70 py-20">
        <div className="container-page">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-brand-600 uppercase">Simple by design</p>
            <h2 id="how" className="mt-3 text-4xl font-black tracking-tighter text-navy-900 sm:text-5xl">How NAAMPATA <span className="font-serif font-medium text-brand-500 italic">works</span></h2>
            <p className="mt-4 text-lg text-muted">Three steps from looking to talking to a local business.</p>
          </Reveal>
          <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
            <div className="pointer-events-none absolute top-14 right-[16%] left-[16%] hidden border-t-2 border-dashed border-brand-500/30 md:block" aria-hidden />
            {STEPS.map((s, i) => (
              <Reveal key={s.title} as="li" delay={i * 130} className="hover-pop group relative overflow-hidden rounded-[32px] border border-line bg-surface p-8 shadow-card">
                <span className="pointer-events-none absolute -top-2 right-5 text-8xl font-black tracking-tighter text-navy-50 transition-colors group-hover:text-brand-50" aria-hidden>{s.n}</span>
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-raised">{s.icon}</span>
                <h3 className="relative mt-6 text-xl font-extrabold text-ink">{s.title}</h3>
                <p className="relative mt-2 leading-7 text-muted">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page grid gap-4 py-12 md:grid-cols-2">
        <Reveal className="hover-pop flex flex-col items-start gap-3 rounded-[32px] bg-navy-50 p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy-900 text-white"><ClipboardPlus className="h-5 w-5" /></span>
          <h2 className="text-2xl font-black tracking-tighter text-navy-900">Need something done?</h2>
          <p className="text-muted">Post a free, private request and matching businesses will get in touch.</p>
          <ButtonLink href="/account/requests/new" variant="navy">Post a request</ButtonLink>
        </Reveal>
        <Reveal delay={120} className="hover-pop flex flex-col items-start gap-3 rounded-[32px] bg-navy-900 p-8 text-white">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500"><Store className="h-5 w-5" /></span>
          <h2 className="text-2xl font-black tracking-tighter">Own a business?</h2>
          <p className="text-slate-300">List it free, reach people searching nearby, and post offers, events and opportunities.</p>
          <ButtonLink href="/business">List My Business</ButtonLink>
        </Reveal>
      </section>
    </>
  );
}
