"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ClipboardPlus, SlidersHorizontal, WifiOff, X } from "lucide-react";
import { Button, ButtonLink, CardSkeleton, Drawer, EmptyState, ErrorState, LoadMore, Select } from "@/components/ui";
import { ListingCard } from "@/components/business/listing-card";
import { PlaceSelector } from "@/components/search/place-selector";
import { PlaceBanner } from "@/components/search/place-context";
import { FilterPanel } from "./filter-panel";
import { useSearchResults } from "./use-search-results";
import { DEFAULT_RADIUS_KM, SORTS, activeFilterCount, parseSearchParams, toSearchParams, type BusinessSearchFilters, type SearchUrlState } from "./search-params";
import { usePlaceStore } from "@/stores/place.store";
import { browserLocationDenied, requestLocation, useLocationStore } from "@/stores/location.store";
import { useCategories } from "@/hooks/use-categories";
import { ApiError } from "@/lib/api-client";
import { resultCount } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ListingSummary } from "@/types/listing";
import type { SearchPlace } from "@/types/search";

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}

export function SearchResultsView() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const handPlace = usePlaceStore((s) => s.place);
  const gpsCity = useLocationStore((s) => s.gpsCity);
  const permission = useLocationStore((s) => s.permission);
  const online = useOnline();
  const state = useMemo(() => parseSearchParams(new URLSearchParams(sp.toString())), [sp]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const categories = useCategories();

  // The place picked by hand wins over GPS (S 3.1.1 step 1); GPS cities only fill in when none is picked (S 3.2.8).
  const place: SearchPlace = useMemo(
    () => (handPlace.placeId || !gpsCity ? handPlace : { countryCode: gpsCity.countryCode, placeId: gpsCity.id, placeName: gpsCity.name, placeKind: "CITY", viaGps: true }),
    [handPlace, gpsCity],
  );
  const hasPlace = Boolean(place.placeId);
  // The radius applies to a city or to GPS with no place; it is greyed for a region or country (S 3.4.4, S 3.4.6).
  const radiusEnabled = place.placeKind === "CITY";
  const sort = state.sort === "relevance" && !state.q.trim() ? "recommended" : state.sort; // Relevance is hidden with an empty box (S 4.6.2)

  const results = useSearchResults(state.q.trim(), place, state.filters, sort);
  const pages = results.data?.pages ?? [];
  const items = pages.flatMap((p) => p.items);
  const nearbyIds = new Set(pages.flatMap((p) => p.groups.nearby));
  // No place and no GPS: one flat list, no headings (S 3.5.2).
  const nearby = hasPlace ? items.filter((i) => nearbyIds.has(i.id)) : [];
  const also = hasPlace ? items.filter((i) => !nearbyIds.has(i.id)) : [];
  const total = pages[0]?.total;
  const didYouMean = pages[0]?.didYouMean;
  const facets = pages[0]?.facets;
  const error = results.error instanceof ApiError ? results.error : null;
  const staleCursor = results.isFetchNextPageError && error?.code === "STALE_CURSOR";
  const rateLimited = error?.status === 429;

  function update(next: Partial<SearchUrlState>) {
    const qs = toSearchParams({ ...state, ...next }).toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }
  const setFilters = (filters: BusinessSearchFilters) => update({ filters });

  // S 3.5.5: the first time a results screen opens, with no place, ask once (NAAMPATA's own explanation first).
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || handPlace.placeId || permission !== "never") return;
    asked.current = true;
    // A refusal that is already on record (browser setting) must stay quiet: the "Location is off" box shows only after
    // the person taps Nearest or Use my location (S 3.5.5).
    void browserLocationDenied().then((denied) => {
      if (denied) useLocationStore.getState().set({ permission: "denied" });
      else void requestLocation();
    });
  }, [handPlace.placeId, permission]);

  // Results load on scroll as well as through the "Load more" button (Rulebook 12.2, web difference 5).
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && results.hasNextPage && !results.isFetchingNextPage && !results.isFetchNextPageError) results.fetchNextPage();
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [results]);

  // Browser back returns to the same scroll position (Rulebook 12.2, web difference 5); filters already live in the URL.
  const scrollKey = `naampata.search.scroll:${sp.toString()}`;
  const restored = useRef(false);
  useEffect(() => {
    const save = () => { try { sessionStorage.setItem(scrollKey, String(window.scrollY)); } catch { /* storage unavailable */ } };
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [scrollKey]);
  useEffect(() => {
    if (restored.current || items.length === 0) return;
    restored.current = true;
    try {
      const y = Number(sessionStorage.getItem(scrollKey));
      if (y > 0) window.scrollTo(0, y);
    } catch { /* storage unavailable */ }
  }, [items.length, scrollKey]);

  function pickSort(value: SearchUrlState["sort"]) {
    if (value === "nearest" && !hasPlace) {
      // Tapping Nearest with no place asks for location the first time and explains a refusal afterwards (ML 3.3, ML 3.3.3).
      void requestLocation().then((ok) => ok && update({ sort: "nearest" }));
      return;
    }
    update({ sort: value });
  }

  const f = state.filters;
  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (place.placeName) chips.push({ key: "place", label: `In ${place.placeName}`, remove: () => { useLocationStore.getState().set({ gpsCity: null }); usePlaceStore.getState().setPlace({ countryCode: place.countryCode }); } });
  else if (place.countryCode) chips.push({ key: "country", label: `Country ${place.countryCode}`, remove: () => { useLocationStore.getState().set({ gpsCity: null }); usePlaceStore.getState().clearPlace(); } });
  if (f.categoryId) chips.push({ key: "cat", label: categories.data?.find((c) => c.id === f.categoryId)?.name ?? "Category", remove: () => setFilters({ ...f, categoryId: undefined }) });
  if (f.radiusKm && f.radiusKm !== DEFAULT_RADIUS_KM) chips.push({ key: "radius", label: `Within ${f.radiusKm} km`, remove: () => setFilters({ ...f, radiusKm: undefined }) });
  if (!f.includeOtherCities) chips.push({ key: "others", label: "This place only", remove: () => setFilters({ ...f, includeOtherCities: true }) });
  if (f.area) chips.push({ key: "area", label: f.area, remove: () => setFilters({ ...f, area: undefined }) });
  if (f.experience) chips.push({ key: "exp", label: `${f.experience}+ years`, remove: () => setFilters({ ...f, experience: undefined }) });
  (["priceRange", "amenities", "workModes", "sellsTo"] as const).forEach((k) =>
    f[k]?.forEach((v) => chips.push({ key: `${k}-${v}`, label: String(v).replace("_", "-").toLowerCase().replace(/^./, (c) => c.toUpperCase()), remove: () => setFilters({ ...f, [k]: (f[k] as string[]).filter((x) => x !== v) }) })),
  );
  const filterCount = activeFilterCount(f);
  const clearAll = () => setFilters({ includeOtherCities: true });
  const offline = !online;

  return (
    <div className="container-page py-6 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="animate-rise text-3xl font-black tracking-tighter text-navy-900 sm:text-4xl">{state.q ? <>Results for “{state.q}”</> : "Browse businesses"}</h1>
          {/* Count and group headings are announced when they change (S 3.10.1). */}
          <p className="mt-1 text-meta" aria-live="polite">
            {results.isLoading ? "Searching…" : total !== undefined ? `${resultCount(total)} ${total === 1 ? "business" : "businesses"}` : null}
            {place.placeName ? ` in ${place.placeName}` : ""}
          </p>
          {/* Rulebook 4.11.9: "Viewing [place] · Back to my area" while the place is a hand pick. */}
          <PlaceBanner className="mt-3" />
          {didYouMean && (
            <p className="mt-2 text-sm">
              Did you mean{" "}
              <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => update({ q: didYouMean })}>
                {didYouMean}
              </button>
              ?
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <PlaceSelector className="max-w-48" />
            <label className="sr-only" htmlFor="sort">Sort by</label>
            <Select id="sort" className="w-44" value={sort} onChange={(e) => pickSort(e.target.value as SearchUrlState["sort"])}>
              {SORTS.filter((s) => s.value !== "relevance" || state.q.trim()).map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </div>
          {!hasPlace && <p className="text-caption">Choose a place to sort by distance.</p>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <Chip active={!!f.openNow} disabled={!!facets && !f.openNow && facets.openNow === 0} onClick={() => setFilters({ ...f, openNow: !f.openNow || undefined })}>Open now</Chip>
        <Chip active={!!f.onlineNow} disabled={!!facets && !f.onlineNow && facets.openNow === 0} onClick={() => setFilters({ ...f, onlineNow: !f.onlineNow || undefined })}>Online now</Chip>
        {chips.map((c) => (
          <button key={c.key} type="button" onClick={c.remove} aria-label={`Remove filter ${c.label}`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-navy-900 bg-navy-900 px-3 text-sm font-medium text-white">
            {c.label}
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        ))}
        <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal className="h-4 w-4" /> Filters{filterCount ? ` (${filterCount})` : ""}
        </Button>
        {(filterCount > 0 || f.openNow || f.onlineNow || place.countryCode) && (
          <Button variant="ghost" size="sm" onClick={() => { useLocationStore.getState().set({ gpsCity: null }); usePlaceStore.getState().clearPlace(); setFilters({ includeOtherCities: true }); }}>
            <X className="h-4 w-4" /> Clear all
          </Button>
        )}
      </div>

      {offline && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-navy-50 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2"><WifiOff className="h-4 w-4" aria-hidden />You&apos;re offline. Showing your last results.</span>
          <Button size="sm" variant="outline" onClick={() => results.refetch()}>Retry</Button>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-4 text-card-title">Filters</h2>
            <FilterPanel filters={f} radiusEnabled={radiusEnabled} hasCity={place.placeKind === "CITY"} onChange={setFilters} facets={facets} />
          </div>
        </aside>

        <section aria-label="Search results" className={cn("min-w-0", offline && "opacity-60")}>
          {results.isLoading ? (
            <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>
          ) : results.isError && items.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface">
              {rateLimited ? (
                // TODO(spec): the rate-limit wording and the bot puzzle (S 8.4.5) are not written in the Search spec.
                <ErrorState title="You are searching very quickly" description="Please wait a moment and try again." onRetry={() => results.refetch()} />
              ) : (
                // "Search is broken" must never look like "nothing found" (S 5.5.1).
                <ErrorState title="Search isn't working right now. Try again in a moment." onRetry={() => results.refetch()} />
              )}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface">
              <EmptyState
                title={state.q ? `“${state.q}”` : "No businesses here"}
                description="No businesses match that here yet"
                action={
                  <>
                    {filterCount > 0 && <Button variant="outline" onClick={clearAll}>Clear all filters</Button>}
                    {radiusEnabled && <Button variant="outline" onClick={() => setFilters({ ...f, radiusKm: 50 })}>Widen the radius to 50 km</Button>}
                    {hasPlace && <Button variant="outline" onClick={() => { useLocationStore.getState().set({ gpsCity: null }); usePlaceStore.getState().setPlace({ countryCode: place.countryCode }); }}>Search a wider area</Button>}
                    <ButtonLink href="/account/requests/new"><ClipboardPlus className="h-4 w-4" /> Post a request</ButtonLink>
                  </>
                }
              />
            </div>
          ) : (
            <div className="space-y-8">
              {hasPlace ? (
                <>
                  <ResultGroup title="Nearby" items={nearby} />
                  <ResultGroup title="Also available" items={also} />
                </>
              ) : (
                <ul className="space-y-3">{items.map((l) => <li key={l.id}><ListingCard listing={l} /></li>)}</ul>
              )}
              <div ref={sentinel} />
              {staleCursor ? (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-navy-50 px-4 py-3 text-sm">
                  <span>Your results have moved on. Refresh to see the latest.</span>
                  <Button size="sm" onClick={() => results.refetch()}>Refresh</Button>
                </div>
              ) : results.isFetchNextPageError ? (
                <ErrorState title="Search isn't working right now. Try again in a moment." onRetry={() => results.fetchNextPage()} />
              ) : (
                <LoadMore hasMore={!!results.hasNextPage} loading={results.isFetchingNextPage} onClick={() => results.fetchNextPage()} />
              )}
              {!results.hasNextPage && items.length > 0 && (
                <p className="text-center text-caption">
                  That&apos;s everything. Can&apos;t find it? <Link href="/account/requests/new" className="font-medium text-brand-600 hover:underline">Post a request</Link>
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        footer={<Button className="w-full" onClick={() => setFiltersOpen(false)}>Show results</Button>}
      >
        <FilterPanel filters={f} radiusEnabled={radiusEnabled} hasCity={place.placeKind === "CITY"} onChange={setFilters} facets={facets} />
      </Drawer>
    </div>
  );
}

/** A heading appears only when its group has at least one result (S 3.2.4). */
function ResultGroup({ title, items }: { title: string; items: ListingSummary[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h2 className="mb-3 text-section-title">{title}</h2>
      <ul className="space-y-3">
        {items.map((l) => (
          <li key={l.id}><ListingCard listing={l} /></li>
        ))}
      </ul>
    </div>
  );
}

function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-surface text-ink hover:border-slate-300",
      )}
    >
      {children}
    </button>
  );
}
