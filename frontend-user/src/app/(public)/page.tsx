import Link from "next/link";
import { MessageSquare, Search, Star } from "lucide-react";
import { SearchBox } from "@/components/search/search-box";
import { PlaceSelector } from "@/components/search/place-selector";
import { ButtonLink, Reveal } from "@/components/ui";
import { categoryService } from "@/services/category.service";

export const metadata = {
  alternates: { canonical: "/" },
};

const STEPS = [
  { icon: <Search className="h-5 w-5" />, title: "Search your area", text: "Choose a city or region, then search for a shop, service or product." },
  { icon: <MessageSquare className="h-5 w-5" />, title: "Contact directly", text: "Call, WhatsApp, email or chat with the business. NAAMPATA takes no cut." },
  { icon: <Star className="h-5 w-5" />, title: "Share your experience", text: "Leave a review to help other people choose well." },
];

/**
 * Home: the search box is the largest element and only the logo sits above it. No businesses and
 * no made-up counts, no location prompt on load, no city guessed from IP (PRD-02).
 */
export default async function HomePage() {
  // TODO(spec): top-level categories come from the founder's category list (PRD-00 4.1).
  const topLevel = await categoryService.topLevel();
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="container-page flex flex-col items-center py-16 text-center sm:py-24">
          <h1 className="animate-rise max-w-2xl text-3xl font-semibold tracking-tight text-navy-900 sm:text-5xl">
            Find local businesses you can <span className="text-brand-500">trust</span>
          </h1>
          <p className="animate-rise rise-delay-1 mt-4 max-w-xl text-base text-muted sm:text-lg">Shops, services and professionals near you. Contact them directly, compare reviews, or post what you need.</p>
          <div className="animate-rise rise-delay-2 relative z-10 mt-8 flex w-full max-w-3xl flex-col gap-3">
            <SearchBox size="lg" />
            <div className="flex items-center justify-center gap-2 text-sm text-muted">
              <span>Searching in</span>
              <PlaceSelector />
            </div>
          </div>
          <div className="animate-rise rise-delay-3 mt-8 flex flex-wrap justify-center gap-2">
            {topLevel.map((c) => (
              <Link key={c.id} href={`/search?q=${encodeURIComponent(c.name)}`} className="hover-pop rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink hover:text-brand-700">
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <Reveal><h2 className="text-section-title text-center">How NAAMPATA works</h2></Reveal>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 120} className="hover-pop rounded-2xl border border-line bg-surface p-6 shadow-card">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{s.icon}</div>
              <h3 className="mt-4 text-card-title">{s.title}</h3>
              <p className="mt-1 text-meta">{s.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="container-page">
        <Reveal className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-navy-900 p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Own a business?</h2>
            <p className="mt-2 max-w-lg text-slate-300">List it free, reach people searching nearby, and post offers, events and opportunities.</p>
          </div>
          <ButtonLink href="/business" size="lg">List your business</ButtonLink>
        </Reveal>
      </section>
    </>
  );
}
