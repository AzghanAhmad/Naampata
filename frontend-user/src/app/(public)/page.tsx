import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, ClipboardPlus, MessageSquare, Search, Star, Store } from "lucide-react";
import { SearchBox } from "@/components/search/search-box";
import { PlaceSelector } from "@/components/search/place-selector";
import { ButtonLink, Reveal } from "@/components/ui";
import { PromoPopup, SideTabs } from "@/features/home/floating-promos";
import { OrganizationJsonLd } from "@/features/home/organization-json-ld";
import { STATS, TRENDING, q } from "@/constants/browse";
import { categoryService } from "@/services/category.service";
import { categoryIcon } from "@/lib/category-icons";
import { categoryHref, homeTiles, topLevel } from "@/lib/category-tiles";

export const metadata: Metadata = { title: { absolute: "NAAMPATA - Find local businesses near you" }, alternates: { canonical: "/" } };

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
  // The same category list (GET /categories) every other screen uses. No business, offer or event is shown on Home (PRD-02 2.3.1, 2.3.3).
  const allCategories = await categoryService.all().catch(() => []);
  return (
    <>
      <OrganizationJsonLd />
      <SideTabs />
      <PromoPopup />

      <section
        aria-labelledby="home-title"
        className="relative isolate flex min-h-[calc(100svh-5rem)] flex-col overflow-hidden bg-gradient-to-b from-brand-50 via-white to-white"
      >
        <div aria-hidden className="hero-blob -top-24 -left-24 h-96 w-96 bg-brand-100" />
        <div aria-hidden className="hero-blob top-1/3 -right-24 h-[28rem] w-[28rem] bg-sky-200 [animation-delay:-6s]" />
        <div aria-hidden className="hero-blob -bottom-32 left-1/3 h-80 w-80 bg-amber-200 [animation-delay:-11s]" />
        <div className="container-page relative flex flex-1 flex-col items-center justify-center py-14 text-center sm:py-20">
          <h1 id="home-title" className="animate-rise text-4xl leading-[1.05] font-black tracking-tighter text-ink sm:text-5xl md:whitespace-nowrap lg:text-6xl xl:text-7xl">
            Find local <span className="text-shimmer">businesses</span> near you
          </h1>
          <p className="animate-rise rise-delay-1 mt-5 max-w-xl text-base text-muted sm:text-xl">Search shops, services and products, then contact them directly.</p>
          <div className="animate-rise rise-delay-2 relative z-20 mt-10 flex w-full max-w-4xl flex-col gap-4 sm:mt-12">
            <SearchBox size="xl" />
            <div className="flex justify-center"><PlaceSelector className="h-12 w-full shrink-0 rounded-full sm:w-72" /></div>
          </div>
          <div className="animate-rise rise-delay-3 mt-8 flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-muted">Trending:</span>
            {TRENDING.map((t) => (
              <Link key={t} href={q(t)} className="hover-pop rounded-full border border-line bg-surface px-4 py-1.5 hover:border-brand-500 hover:text-brand-700">{t}</Link>
            ))}
          </div>
        </div>
        <a href="#cats" aria-label="Scroll to categories" className="scroll-cue relative mx-auto mb-6 block text-muted hover:text-brand-600">
          <ChevronDown className="h-8 w-8" />
        </a>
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
