"use client";

import { useId, useState } from "react";
import { Inline, plain } from "@/components/content/inline";
import { cn } from "@/lib/cn";

export interface Faq { id: number; tab: "everyone" | "businesses" | "account" | "earn"; question: string; answer: string }

const TABS = [
  { id: "everyone", label: "Everyone" },
  { id: "businesses", label: "Businesses" },
  { id: "account", label: "Account" },
  { id: "earn", label: "Earn with NAAMPATA" },
] as const;

/**
 * All entries are always in the HTML (so Google indexes them); the active tab and the search only toggle `hidden`.
 * A search looks across all four tabs (PRD-02 2.8.2).
 */
export function FaqBrowser({ faqs }: { faqs: Faq[] }) {
  const [tab, setTab] = useState<Faq["tab"]>("everyone");
  const [query, setQuery] = useState("");
  const inputId = useId();
  const q = query.trim().toLowerCase();
  const matches = (f: Faq) => !q || `${f.question} ${plain(f.answer)}`.toLowerCase().includes(q);
  const visible = (f: Faq) => (q ? matches(f) : f.tab === tab);
  const shown = faqs.filter(visible).length;

  return (
    <div className="not-prose space-y-5">
      <div>
        <label htmlFor={inputId} className="sr-only">Search the FAQs</label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search the FAQs"
          className="h-11 w-full rounded-xl border border-line bg-surface px-4 text-sm text-ink outline-none focus:border-brand-500"
        />
      </div>
      <div role="tablist" aria-label="FAQ sections" className={cn("flex flex-wrap gap-2", q && "opacity-50")}>
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={!q && tab === t.id}
            onClick={() => { setQuery(""); setTab(t.id); }}
            className={cn("rounded-full border px-4 py-2 text-sm font-medium", !q && tab === t.id ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface text-ink hover:bg-navy-50")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {faqs.map((f) => (
          <details key={f.id} hidden={!visible(f)} className="group px-4 py-3">
            <summary className="cursor-pointer list-none text-[15px] font-semibold text-ink marker:hidden">{f.question}</summary>
            <p className="mt-2 whitespace-pre-line text-[15px] leading-7 text-ink/90"><Inline text={f.answer} /></p>
          </details>
        ))}
      </div>
      {shown === 0 && <p role="status" className="text-sm text-muted">No question matches your search.</p>}
    </div>
  );
}
