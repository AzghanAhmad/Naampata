"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, Clock, FolderTree, Package, Search, Sparkles, TrendingUp, X } from "lucide-react";
import { searchService } from "@/services/search.service";
import { usePlaceStore } from "@/stores/place.store";
import { useAuthStore } from "@/stores/auth.store";
import { useDebounced } from "@/hooks/use-debounced";
import { LIMITS } from "@/constants/limits";
import { cn } from "@/lib/cn";
import type { Suggestion } from "@/types/search";

const ICONS: Record<Suggestion["kind"], React.ReactNode> = {
  DID_YOU_MEAN: <Sparkles className="h-4 w-4" />,
  BUSINESS: <Building2 className="h-4 w-4" />,
  CATEGORY: <FolderTree className="h-4 w-4" />,
  PRODUCT: <Package className="h-4 w-4" />,
  POPULAR: <TrendingUp className="h-4 w-4" />,
  SEARCH: <Search className="h-4 w-4" />,
};

const GROUP_LABEL: Partial<Record<Suggestion["kind"], string>> = {
  DID_YOU_MEAN: "Did you mean",
  BUSINESS: "Businesses",
  CATEGORY: "Categories",
  PRODUCT: "Products",
  POPULAR: "Popular searches",
};

export function SearchBox({ initial = "", size = "md", className, autoFocus }: { initial?: string; size?: "md" | "lg" | "xl"; className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const countryCode = usePlaceStore((s) => s.place.countryCode);
  // Guests have no recent-search history; it lives on the account (S 2.1, S 4.3.7).
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  // Suggestions start after 2 characters and a 300 ms pause (Search S).
  const debounced = useDebounced(text, 300);

  useEffect(() => {
    setText(initial);
  }, [initial]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => !wrapRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const suggestions = useQuery({
    queryKey: ["suggest", countryCode, debounced],
    queryFn: ({ signal }) => searchService.suggest(debounced, countryCode, signal),
    enabled: open && debounced.trim().length >= 2,
    staleTime: 60_000,
  });

  const emptyBox = open && text.trim().length === 0;
  const popular = useQuery({ queryKey: ["suggest", countryCode, ""], queryFn: ({ signal }) => searchService.suggest("", countryCode, signal), enabled: emptyBox, staleTime: 6 * 3600_000 });
  const recentRows: Suggestion[] = signedIn && emptyBox ? recent.map((r) => ({ kind: "SEARCH" as const, label: r })) : [];
  const showRecent = recentRows.length > 0;
  // Empty box: recent searches first, then popular searches, never a blank panel (S 4.3.6).
  // Typed text: Did you mean, Businesses, Categories, Products, Popular searches, then Search "text" as the last row, always,
  // even for a misspelled word or while the list is still loading or has failed (S 4.3.3, S 4.3.5).
  const searchRow: Suggestion = { kind: "SEARCH", label: `Search “${text.trim()}”` };
  const rows: Suggestion[] = emptyBox ? [...recentRows, ...(popular.data ?? [])] : open && text.trim().length >= 2 ? [...(suggestions.data ?? []), searchRow] : [];

  function go(q: string) {
    const query = q.trim();
    // An empty search is valid: every listing in the place, sorted Recommended (S 13.2).
    if (signedIn) searchService.addRecent(query);
    setOpen(false);
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  }

  function pick(s: Suggestion) {
    if (s.href) {
      setOpen(false);
      router.push(s.href);
      return;
    }
    if (s.kind === "SEARCH" && !emptyBox) return go(text);
    go(s.label);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && rows[active]) pick(rows[active]);
      else go(text);
    }
  }

  const xl = size === "xl";
  const lg = size === "lg" || xl;

  return (
    <div ref={wrapRef} className={cn("relative w-full", className)}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); go(text); }} className="relative">
        <Search className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted", xl ? "left-5 h-6 w-6 sm:left-6 sm:h-7 sm:w-7" : lg ? "left-5 h-5 w-5" : "left-3.5 h-4 w-4")} aria-hidden />
        <input
          type="search"
          role="combobox"
          aria-expanded={open && rows.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Search shops, services or businesses"
          placeholder="Search shops, services or businesses"
          maxLength={LIMITS.searchQuery}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => { setText(e.target.value); setActive(-1); setOpen(true); }}
          onFocus={() => { setRecent(searchService.recent()); setOpen(true); }}
          onKeyDown={onKeyDown}
          className={cn(
            "w-full rounded-xl border border-line bg-surface text-ink placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none [&::-webkit-search-cancel-button]:hidden",
            xl ? "h-16 rounded-full pr-36 pl-14 text-lg shadow-raised transition-shadow duration-300 hover:shadow-xl focus:shadow-[0_0_0_6px_rgb(249_115_22/0.15),0_20px_40px_-12px_rgb(249_115_22/0.35)] sm:h-20 sm:pr-44 sm:pl-16 sm:text-2xl" : lg ? "h-14 rounded-2xl pr-32 pl-13 text-base shadow-raised" : "h-10 pr-10 pl-10 text-sm",
          )}
        />
        {text && (
          <button
            type="button"
            onClick={() => { setText(""); setOpen(true); }}
            className={cn("absolute top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-navy-50 hover:text-ink", xl ? "right-32 sm:right-40" : lg ? "right-28" : "right-2.5")}
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {lg && (
          <button type="submit" className={cn("absolute top-2 right-2 bottom-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-600", xl && "rounded-full px-6 text-base active:scale-95 sm:px-9 sm:text-xl")}>
            Search
          </button>
        )}
      </form>

      {open && rows.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-40 mt-2 max-h-[60vh] w-full animate-fade-in overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-raised">
          {rows.map((s, i) => {
            const header = emptyBox ? (s.kind === "SEARCH" ? (i === 0 ? "Recent searches" : null) : GROUP_LABEL[s.kind] && rows[i - 1]?.kind !== s.kind ? GROUP_LABEL[s.kind] : null) : GROUP_LABEL[s.kind] && rows[i - 1]?.kind !== s.kind ? GROUP_LABEL[s.kind] : null;
            return (
              <li key={`${s.kind}-${s.label}-${i}`}>
                {header && <p className="px-3 pt-2 pb-1 text-caption font-medium tracking-wide uppercase">{header}</p>}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={active === i}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(s)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", active === i ? "bg-navy-50" : "")}
                >
                  <span className="text-muted">{emptyBox && s.kind === "SEARCH" ? <Clock className="h-4 w-4" /> : ICONS[s.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{s.label}</span>
                    {s.sublabel && <span className="block truncate text-caption">{s.sublabel}</span>}
                  </span>
                  {emptyBox && s.kind === "SEARCH" && (
                    <button
                      type="button"
                      aria-label={`Remove ${s.label} from recent searches`}
                      className="rounded p-0.5 text-muted hover:text-ink"
                      onClick={(e) => { e.stopPropagation(); searchService.removeRecent(s.label); setRecent(searchService.recent()); }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
          {showRecent && (
            <li className="border-t border-line px-3 pt-2 pb-1">
              <button type="button" className="text-xs font-medium text-brand-600 hover:underline" onClick={() => { searchService.clearRecent(); setRecent([]); }}>
                Clear all
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
