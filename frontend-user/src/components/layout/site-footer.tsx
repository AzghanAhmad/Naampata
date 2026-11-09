import Link from "next/link";
import { Logo } from "./logo";
import { LEGAL_PAGES } from "@/constants/legal";
import { CookieSettingsLink } from "./cookie-consent";

const COLUMNS = [
  {
    title: "NAAMPATA",
    links: [
      { href: "/about", label: "About" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/contact", label: "Contact us" },
      { href: "/credits", label: "Credits" },
    ],
  },
  {
    title: "For businesses",
    links: [
      { href: "/business", label: "List your business" },
      { href: "/account/business", label: "Business dashboard" },
    ],
  },
];

/** One footer with every published legal link (PRD-02). */
export function SiteFooter() {
  const legal = LEGAL_PAGES.filter((p) => p.published);
  return (
    <footer className="mt-16 bg-navy-900 text-slate-300">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo inverted />
          <p className="max-w-xs text-sm text-slate-400">Find trusted local businesses, contact them directly, and post what you need.</p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="text-sm font-semibold text-white">{col.title}</h2>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => (
                <li key={l.href}><Link href={l.href} className="text-sm hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <h2 className="text-sm font-semibold text-white">Legal</h2>
          <ul className="mt-3 grid grid-cols-1 gap-2">
            {legal.map((l) => (
              <li key={l.slug}><Link href={`/${l.slug}`} className="text-sm hover:text-white">{l.title}</Link></li>
            ))}
            <li><CookieSettingsLink /></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-xs text-slate-400">© NAAMPATA. All rights reserved. English is the governing language of all legal pages.</p>
      </div>
    </footer>
  );
}
