"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HERO_SLIDES } from "@/constants/browse";
import { categoryIcon } from "@/lib/category-icons";
import { categoryHref } from "@/lib/category-tiles";
import type { CategoryRef } from "@/types/listing";
import { cn } from "@/lib/cn";

/** Auto-rotating banner with dots; pauses on hover or focus. Pure CSS visuals: nothing is fetched from outside. */
export function HeroCarousel() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % HERO_SLIDES.length), 5500);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <div
      className="relative h-72 overflow-hidden rounded-3xl bg-navy-900 sm:h-80 lg:h-full lg:min-h-[320px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      role="region"
      aria-roledescription="carousel"
      aria-label="Highlights"
    >
      {HERO_SLIDES.map((s, n) => {
        const Icon = s.icon;
        return (
          <div key={s.title} aria-hidden={n !== i} className={cn("absolute inset-0 bg-gradient-to-br transition-opacity duration-700", s.tone, n === i ? "opacity-100" : "pointer-events-none opacity-0")}>
            <Icon className="absolute -right-6 -bottom-8 h-64 w-64 text-white/10 sm:h-80 sm:w-80" aria-hidden />
            <div className="absolute top-8 right-12 h-24 w-24 rounded-full border-[14px] border-white/10" aria-hidden />
            <div className="relative flex h-full max-w-md flex-col justify-center p-7 text-white sm:p-10">
              <h2 className="text-3xl leading-tight font-black tracking-tighter sm:text-4xl">{s.title}</h2>
              <p className="mt-3 text-slate-100">{s.text}</p>
              <Link href={s.href} tabIndex={n === i ? 0 : -1} className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-navy-900 shadow-raised hover:bg-brand-50">
                {s.cta} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        );
      })}
      <div className="absolute bottom-4 left-7 flex gap-2 sm:left-10">
        {HERO_SLIDES.map((s, n) => (
          <button key={s.title} type="button" aria-label={`Show slide ${n + 1}`} aria-current={n === i} onClick={() => setI(n)} className={cn("h-2 rounded-full transition-all", n === i ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80")} />
        ))}
      </div>
    </div>
  );
}

const PROMO_TONES = ["bg-navy-700", "bg-brand-600", "bg-navy-900", "bg-teal-700"] as const;

/** Four category cards beside the banner; the categories come from the shared category list. */
export function PromoCards({ categories }: { categories: CategoryRef[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {categories.map((c, i) => {
        const Icon = categoryIcon(c.name);
        return (
          <li key={c.id}>
            <Link href={categoryHref(c)} className={cn("hover-pop group relative flex h-full min-h-36 flex-col justify-between overflow-hidden rounded-3xl p-4 text-white", PROMO_TONES[i % PROMO_TONES.length])}>
              <Icon className="absolute -right-3 -bottom-3 h-24 w-24 text-white/15 transition-transform duration-300 group-hover:scale-110" aria-hidden />
              <div className="relative">
                <h3 className="text-lg leading-tight font-extrabold">{c.name}</h3>
                <p className="mt-0.5 text-sm text-white/80">Browse businesses</p>
              </div>
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-navy-900 transition-transform group-hover:translate-x-1"><ArrowRight className="h-4 w-4" /></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
