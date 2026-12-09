import Link from "next/link";
import { Logo } from "./logo";
import { LEGAL_PAGES, LEGAL_REDIRECTS } from "@/constants/legal";
import { CookieSettingsLink } from "./cookie-consent";
import { SUPPORT, telHref } from "@/constants/site";

const q = (term: string) => `/search?q=${encodeURIComponent(term)}`;

// Company column per PRD-02 2.6 (FAQs sits between For businesses and Contact, W12); legal row lists pages 01-07 then Refunds and Customer data.
const COLUMNS = [
  {
    title: "Discover",
    links: [
      { href: q("restaurants"), label: "Restaurants" },
      { href: q("health & wellness"), label: "Health & Wellness" },
      { href: q("education"), label: "Education" },
      { href: q("automotive"), label: "Automotive" },
      { href: "/offers", label: "Offers" },
      { href: "/events", label: "Events" },
      { href: "/auctions", label: "Auctions" },
      { href: "/opportunities", label: "Business opportunities" },
    ],
  },
  {
    title: "For businesses",
    links: [
      { href: "/register", label: "Sign Up" },
      { href: "/login", label: "Business Login" },
      { href: "/forgot-password", label: "Forgot Password" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About Us" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/business", label: "For businesses" },
      { href: "/faqs", label: "FAQs" },
      { href: "/contact", label: "Contact" },
      { href: "/affiliate", label: "Earn with NAAMPATA" },
    ],
  },
];


/** One footer with every published legal link (PRD-02). */
export function SiteFooter() {
  const legal = LEGAL_PAGES.filter((p) => p.published);
  return (
    <footer className="mt-16 bg-navy-900 text-slate-300">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo inverted />
          <p className="max-w-xs text-sm text-slate-400">Discover local businesses, services and professionals near you. Contact them directly, compare reviews, or post what you need.</p>
          <ul className="space-y-1.5 text-sm text-slate-300">
            {SUPPORT.email && <li><a href={`mailto:${SUPPORT.email}`} className="hover:text-brand-500">{SUPPORT.email}</a></li>}
            {SUPPORT.phone && <li><a href={telHref(SUPPORT.phone)} className="hover:text-brand-500">{SUPPORT.phone}</a></li>}
            {SUPPORT.address.length > 0 && <li className="text-slate-400">{SUPPORT.address.join(", ")}</li>}
          </ul>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="text-sm font-bold tracking-wide text-white">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}><Link href={l.href} className="text-sm hover:text-brand-500">{l.label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-4 py-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 NAAMPATA (SMC-PRIVATE) LIMITED. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {legal.map((l) => (
              <li key={l.slug}><Link href={`/${l.slug}`} className="hover:text-white">{l.title}</Link></li>
            ))}
            {LEGAL_REDIRECTS.map((l) => (
              <li key={l.href}><Link href={l.href} className="hover:text-white">{l.label}</Link></li>
            ))}
            <li><Link href="/credits" className="hover:text-white">Credits</Link></li>
            <li><CookieSettingsLink /></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
