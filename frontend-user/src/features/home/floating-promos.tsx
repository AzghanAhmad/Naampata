"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

const KEY = "naampata.promoDismissed";

/** Two vertical tabs on the right edge, always visible on large screens. */
export function SideTabs() {
  return (
    <div className="fixed top-1/2 right-0 z-30 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
      <Link href="/business" className="rounded-l-2xl bg-brand-500 px-2.5 py-4 text-sm font-bold text-white shadow-raised [writing-mode:vertical-rl] hover:bg-brand-600">Advertise</Link>
      <Link href="/account/business/new" className="rounded-l-2xl bg-navy-900 px-2.5 py-4 text-sm font-bold text-white shadow-raised [writing-mode:vertical-rl] hover:bg-navy-800">Free Listing</Link>
    </div>
  );
}

/** Dismissible promo card shown a few seconds after load; stays closed for the rest of the visit. */
export function PromoPopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KEY)) return;
    } catch {
      /* storage unavailable: show once per page load */
    }
    const t = setTimeout(() => setOpen(true), 4000);
    return () => clearTimeout(t);
  }, []);

  if (!open) return null;
  const close = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
  };
  return (
    <aside aria-label="Promotion" className="fixed bottom-4 left-4 z-30 hidden w-80 animate-slide-up overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 to-navy-700 p-6 text-white shadow-overlay sm:block">
      <button type="button" onClick={close} aria-label="Close" className="absolute top-3 right-3 rounded-full bg-white/10 p-1 hover:bg-white/20"><X className="h-4 w-4" /></button>
      <p className="text-xl leading-tight font-black tracking-tight">Connect with local customers</p>
      <p className="mt-2 text-sm text-slate-200">Create your business profile in under 2 minutes.</p>
      <Link href="/account/business/new" onClick={close} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 hover:bg-brand-50">
        List Your Business <span className="rounded-md bg-brand-500 px-1.5 py-0.5 text-xs text-white">FREE</span>
      </Link>
    </aside>
  );
}
