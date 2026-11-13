import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/ui";
import { SearchBox } from "@/components/search/search-box";
import { PlaceSelector } from "@/components/search/place-selector";
import { CATEGORY_GROUPS, QUICK_LINKS, TRENDING, WIDE_SERVICES, q } from "@/constants/browse";

const TILE_TONES = [
  "from-navy-700 to-navy-900",
  "from-brand-500 to-brand-600",
  "from-teal-600 to-teal-800",
  "from-navy-600 to-navy-800",
  "from-brand-600 to-navy-800",
  "from-teal-700 to-navy-900",
] as const;

/** Shown on /search before anything is typed: a search banner, quick links, then grouped category cards. */
export function BrowseView() {
  return (
    <div>
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="pointer-events-none absolute -top-20 -right-10 h-72 w-72 rounded-full border-[40px] border-brand-500/15" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-brand-500/10 blur-3xl" aria-hidden />
        <div className="container-page relative py-12 sm:py-16">
          <p className="animate-rise text-xs font-bold tracking-[0.2em] text-brand-500 uppercase">Explore</p>
          <h1 className="animate-rise rise-delay-1 mt-3 max-w-2xl text-4xl leading-[1.02] font-black tracking-tighter sm:text-6xl">
            What are you <span className="font-serif font-medium text-brand-500 italic">looking</span> for?
          </h1>
          <div className="animate-rise rise-delay-2 relative z-20 mt-7 flex max-w-3xl flex-col gap-3 sm:flex-row">
            <PlaceSelector className="h-12 shrink-0 border-white/10 sm:w-56" />
            <SearchBox className="flex-1" />
          </div>
          <div className="animate-rise rise-delay-3 mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-400">Trending:</span>
            {TRENDING.slice(0, 6).map((t) => (
              <Link key={t} href={q(t)} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-slate-100 hover:border-brand-500 hover:bg-white/10">{t}</Link>
            ))}
          </div>
        </div>
      </section>

      <nav aria-label="Quick categories" className="sticky top-16 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <ul className="container-page flex gap-8 overflow-x-auto py-3.5 text-sm font-medium whitespace-nowrap [scrollbar-width:none]">
          {QUICK_LINKS.map((l) => (
            <li key={l}><Link href={q(l)} className="text-ink hover:text-brand-600">{l}</Link></li>
          ))}
          <li><a href="#all-categories" className="font-bold text-brand-600 hover:underline">Popular Categories</a></li>
        </ul>
      </nav>

      <div id="all-categories" className="container-page scroll-mt-32 py-12">
        <Reveal>
          <h2 className="text-3xl font-black tracking-tighter text-navy-900">Popular <span className="text-brand-500">categories</span></h2>
          <p className="mt-1.5 text-meta">Pick a category, or use the search box above to find a business by name.</p>
        </Reveal>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {CATEGORY_GROUPS.map((g, gi) => (
            <Reveal key={g.title} delay={(gi % 2) * 100} className="rounded-[28px] border border-line bg-surface p-6 shadow-card">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-extrabold text-ink">{g.title}</h3>
                <Link href={q(g.title)} className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">View all <ArrowUpRight className="h-4 w-4" /></Link>
              </div>
              <ul className="mt-5 grid grid-cols-3 gap-3">
                {g.items.map((it, ii) => {
                  const Icon = it.icon;
                  return (
                    <li key={it.label}>
                      <Link href={q(it.label)} className="group block text-center">
                        <span className={`hover-pop relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${TILE_TONES[(gi + ii) % TILE_TONES.length]}`}>
                          <Icon className="absolute -right-3 -bottom-3 h-20 w-20 text-white/15 transition-transform duration-300 group-hover:scale-110" aria-hidden />
                          <Icon className="relative h-9 w-9 text-white" aria-hidden />
                        </span>
                        <span className="mt-2 block text-sm font-semibold text-ink group-hover:text-brand-700">{it.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-6 flex flex-col gap-6 rounded-[28px] border border-line bg-gradient-to-r from-navy-50 to-white p-6 shadow-card sm:p-8 lg:flex-row lg:items-center">
          <div className="lg:w-1/3">
            <h2 className="text-2xl font-black tracking-tighter text-navy-900">More services</h2>
            <p className="mt-1 text-meta">Quick links to other things people look for.</p>
          </div>
          <ul className="grid flex-1 grid-cols-3 gap-4 sm:grid-cols-5">
            {WIDE_SERVICES.map((s) => {
              const Icon = s.icon;
              return (
                <li key={s.label}>
                  <Link href={q(s.label)} className="group flex flex-col items-center gap-2 text-center">
                    <span className="hover-pop flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-surface text-navy-700 group-hover:text-brand-600"><Icon className="h-7 w-7" /></span>
                    <span className="text-sm font-medium">{s.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </div>
  );
}
