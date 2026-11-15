import Link from "next/link";
import { Logo } from "./logo";
import { LEGAL_PAGES } from "@/constants/legal";
import { CookieSettingsLink } from "./cookie-consent";

const q = (term: string) => `/search?q=${encodeURIComponent(term)}`;

// Groups as on naampata.com; Company links to the company's own pages.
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
      { href: "/contact", label: "Contact" },
      { href: "/terms", label: "Terms of Service" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/refunds", label: "Refund Policy" },
    ],
  },
];

const IN_COMPANY = new Set(["terms", "privacy", "refunds"]);

/** One footer with every published legal link (PRD-02). */
export function SiteFooter() {
  const otherLegal = LEGAL_PAGES.filter((p) => p.published && !IN_COMPANY.has(p.slug));
  return (
    <footer className="mt-16 bg-navy-900 text-slate-300">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo inverted />
          <p className="max-w-xs text-sm text-slate-400">Discover local businesses, services and professionals near you. Contact them directly, compare reviews, or post what you need.</p>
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
          <p>© 2026 naampata. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li><Link href="/how-it-works" className="hover:text-white">How it works</Link></li>
            {otherLegal.map((l) => (
              <li key={l.slug}><Link href={`/${l.slug}`} className="hover:text-white">{l.title}</Link></li>
            ))}
            <li><Link href="/credits" className="hover:text-white">Credits</Link></li>
            <li><CookieSettingsLink /></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
