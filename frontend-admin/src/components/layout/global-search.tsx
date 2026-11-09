"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, Loader2, Package, Search, User } from "lucide-react";
import { searchService } from "@/services/search.service";
import type { SearchHit } from "@/types/search";
import { useDebounced } from "@/hooks/use-debounced";

const GROUPS = [
  { key: "accounts", label: "Accounts", icon: User },
  { key: "listings", label: "Listings", icon: Building2 },
  { key: "items", label: "Items", icon: Package },
] as const;

/** AP 4.5 one-box search. Rendered only for admins holding INVESTIGATE. */
export function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const debounced = useDebounced(q, 250);
  const box = useRef<HTMLDivElement>(null);
  const { data, isFetching } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => searchService.search(debounced),
    enabled: debounced.trim().length >= 2,
  });

  useEffect(() => {
    const onDoc = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const total = data ? data.accounts.length + data.listings.length + data.items.length : 0;

  return (
    <div ref={box} className="relative w-full max-w-xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim().length >= 2) {
            setOpen(false);
            router.push(`/search?q=${encodeURIComponent(q.trim())}`);
          }
        }}
      >
        <label htmlFor="global-search" className="sr-only">
          Search accounts, listings and items
        </label>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id="global-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder="Phone, email, listing, item, account ID, city"
          autoComplete="off"
          className="h-10 w-full rounded-xl border border-line bg-canvas pr-9 pl-9 text-sm placeholder:text-slate-400 focus:border-brand-500 focus:bg-surface focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        {isFetching && <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />}
      </form>
      {open && debounced.trim().length >= 2 && data && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-raised">
          {total === 0 ? (
            <p className="px-3 py-4 text-center text-meta">No accounts, listings or items match “{debounced}”.</p>
          ) : (
            GROUPS.map((g) => {
              const hits: SearchHit[] = data[g.key];
              if (hits.length === 0) return null;
              const Icon = g.icon;
              return (
                <div key={g.key} className="py-1">
                  <p className="px-3 py-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{g.label}</p>
                  {hits.map((h) => (
                    <Link key={h.id} href={h.href} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-navy-50">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{h.title}</span>
                        <span className="block truncate text-xs text-muted">{h.subtitle}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
