"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";
import { Button, Checkbox, Drawer, ErrorState, Field, Input, LoadMore, Radio, Select, Skeleton } from "@/components/ui";
import { resultCount } from "@/lib/format";
import { PlaceBanner, PlaceChip, PlaceEmptyState, useEffectivePlace, usePlaceOrigin } from "@/components/search/place-context";
import { itemService } from "@/services/item.service";
import { BIDDING_METHODS, type AuctionBrowseParams, type AuctionSort, type BiddingMethod, type ReachFilter, type WhenFilter } from "@/types/item";
import { AuctionCard } from "./auction-card";
import { browserZone } from "./lib/time";

const SORTS: { value: AuctionSort; label: string }[] = [
  { value: "SOONEST", label: "Soonest first" },
  { value: "NEAREST", label: "Nearest" },
  { value: "NEWEST", label: "Newest" },
  { value: "POPULAR", label: "Most popular" },
  { value: "RECOMMENDED", label: "Recommended" },
  { value: "RELEVANCE", label: "Relevance" },
];
/** Rule 5.7.6.2 with the Auctions noun. */
const REACH: { value: ReachFilter; label: string }[] = [
  { value: "CITY", label: "City auctions only" },
  { value: "REGIONAL", label: "+ regional" },
  { value: "NATIONAL", label: "+ national" },
  { value: "ALL", label: "Everything" },
];
const WHEN: { value: WhenFilter; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "TOMORROW", label: "Tomorrow" },
  { value: "WEEK", label: "This week" },
  { value: "DATE", label: "Pick a date" },
];
const RADII = [1, 5, 10, 25, 50]; // Rule 7.7

type Filters = Omit<AuctionBrowseParams, "q" | "placeId" | "gps" | "sort" | "viewerZone" | "cursor">;

const toggle = <T,>(list: T[] | undefined, v: T) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);

/**
 * AU 9 Auctions browse screen: its own tab (Rule 5.1.1), only Live auctions with paid days and no hiding flag.
 * The place is THE place the visitor chose in the header (R 4.11.1, 4.11.2); there are no country or city boxes here.
 */
export function AuctionsBrowse({ hrefForAuction, hrefBase }: { hrefForAuction?: (id: string) => string | undefined; hrefBase?: string }) {
  const hrefOf = (id: string) => hrefForAuction?.(id) ?? (hrefBase ? `${hrefBase}/${id}` : undefined);
  const [q, setQ] = useState("");
  const { place, filter: placeFilter } = useEffectivePlace();
  const origin = usePlaceOrigin(place); // R 4.11.3: the chosen city's centre is the origin for Nearest
  const [sort, setSort] = useState<AuctionSort | undefined>();
  const [filters, setFilters] = useState<Filters>({ reach: "ALL" });
  const [panel, setPanel] = useState(false);
  const zone = useMemo(() => browserZone(), []);
  // Rule 5.8 / 5.8.1: Soonest first by default; Relevance takes over while text is typed.
  const effectiveSort: AuctionSort = sort ?? (q.trim() ? "RELEVANCE" : "SOONEST");
  const params: AuctionBrowseParams = { ...filters, q: q.trim() || undefined, ...placeFilter, origin, sort: effectiveSort, viewerZone: zone };

  const query = useInfiniteQuery({
    queryKey: ["auctions", "browse", params],
    queryFn: ({ pageParam }) => itemService.browseAuctions({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const first = query.data?.pages[0];
  const cards = query.data?.pages.flatMap((p) => p.items) ?? [];
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  const chips: { label: string; clear: () => void }[] = [
    ...(filters.categories ?? []).map((c) => ({ label: c, clear: () => set({ categories: toggle(filters.categories, c) }) })),
    ...(filters.methods ?? []).map((m) => ({ label: BIDDING_METHODS.find((x) => x.value === m)!.label, clear: () => set({ methods: toggle(filters.methods, m) }) })),
    ...(filters.areas ?? []).map((a) => ({ label: a, clear: () => set({ areas: toggle(filters.areas, a) }) })),
    ...(filters.noReserveOnly ? [{ label: "No reserve only", clear: () => set({ noReserveOnly: false }) }] : []),
    ...(filters.startingSoon ? [{ label: "Starting soon", clear: () => set({ startingSoon: false }) }] : []),
    ...(filters.when ? [{ label: filters.when === "DATE" ? filters.date ?? "Pick a date" : WHEN.find((w) => w.value === filters.when)!.label, clear: () => set({ when: undefined, date: undefined }) }] : []),
    ...(filters.reach && filters.reach !== "ALL" ? [{ label: REACH.find((r) => r.value === filters.reach)!.label, clear: () => set({ reach: "ALL" }) }] : []),
    ...(filters.radiusKm ? [{ label: `Within ${filters.radiusKm} km`, clear: () => set({ radiusKm: undefined }) }] : []),
    ...(filters.delivery ? [{ label: filters.delivery.map((d) => (d === "ONLINE" ? "Online" : "In person")).join(" or "), clear: () => set({ delivery: undefined }) }] : []),
    ...(filters.businessCategory ? [{ label: filters.businessCategory, clear: () => set({ businessCategory: undefined }) }] : []),
  ];

  const radiusApplies = !!origin;
  return (
    <div className="space-y-4">
      {/* Rule 4.11.9: persistent while a place is chosen by hand. */}
      <PlaceBanner />
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <Input aria-label="What are you looking for?" placeholder="Search auctions, e.g. tractors" value={q} onChange={(e) => setQ(e.target.value)} />
        <PlaceChip className="sm:max-w-64" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setPanel(true)}><SlidersHorizontal className="h-4 w-4" />Filters</Button>
        <Button size="sm" variant={filters.noReserveOnly ? "navy" : "outline"} aria-pressed={!!filters.noReserveOnly} onClick={() => set({ noReserveOnly: !filters.noReserveOnly })}>No reserve only</Button>
        <Button size="sm" variant={filters.startingSoon ? "navy" : "outline"} aria-pressed={!!filters.startingSoon} onClick={() => set({ startingSoon: !filters.startingSoon })}>Starting soon</Button>
        {WHEN.filter((w) => w.value !== "DATE").map((w) => (
          <Button key={w.value} size="sm" variant={filters.when === w.value ? "navy" : "outline"} aria-pressed={filters.when === w.value} onClick={() => set({ when: filters.when === w.value ? undefined : w.value, date: undefined })}>{w.label}</Button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="au-sort" className="text-meta">Sort</label>
          <Select id="au-sort" value={effectiveSort} onChange={(e) => setSort(e.target.value as AuctionSort)}>
            {SORTS.filter((s) => s.value !== "RELEVANCE" || q.trim()).map((s) => (
              <option key={s.value} value={s.value} disabled={s.value === "NEAREST" && !origin}>{s.label}</option>
            ))}
          </Select>
        </div>
      </div>
      {!origin && first && <p className="text-caption">Choose a city to sort by distance.</p>}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <span key={c.label} className="inline-flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-1.5 pl-3 text-sm text-navy-900">
              {c.label}<button type="button" aria-label={`Remove ${c.label}`} onClick={c.clear} className="rounded-full p-0.5 hover:bg-navy-100"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          <Button variant="ghost" size="sm" onClick={() => setFilters({ reach: "ALL" })}>Clear all</Button>
        </div>
      )}

      {first && <p className="text-meta" aria-live="polite">{resultCount(first.total)} auctions</p>}
      {query.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-72 rounded-2xl" />)}</div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : cards.length === 0 ? (
        <PlaceEmptyState filtersActive={chips.length > 0} onClearFilters={() => setFilters({ reach: "ALL" })} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => <AuctionCard key={c.id} card={c} href={hrefOf(c.id)} />)}
          </div>
          <LoadMore onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage} hasMore={!!query.hasNextPage} />
        </>
      )}

      <Drawer open={panel} onClose={() => setPanel(false)} title="Filters" footer={<Button onClick={() => setPanel(false)}>Show {first ? resultCount(first.total) : ""} auctions</Button>}>
        <div className="space-y-6">
          <fieldset className="space-y-2">
            <legend className="text-label">Auction category</legend>
            {/* AU 9.3: counts per category; a category with no result is never offered (Rule 5.7.5). */}
            {Object.entries(first?.categoryCounts ?? {}).map(([cat, n]) => (
              <Checkbox key={cat} label={`${cat} (${n})`} checked={!!filters.categories?.includes(cat)} onChange={() => set({ categories: toggle(filters.categories, cat) })} />
            ))}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-label">Bidding method</legend>
            {BIDDING_METHODS.map((m) => (
              <Checkbox key={m.value} label={m.label} checked={!!filters.methods?.includes(m.value)} onChange={() => set({ methods: toggle<BiddingMethod>(filters.methods, m.value) })} />
            ))}
            <p className="text-caption">Auctions with no bidding method are left out while this is on.</p>
          </fieldset>
          <Checkbox label="No reserve only" checked={!!filters.noReserveOnly} onChange={() => set({ noReserveOnly: !filters.noReserveOnly })} />
          <fieldset className="space-y-2">
            <legend className="text-label">When</legend>
            {WHEN.map((w) => <Radio key={w.value} name="au-when" label={w.label} checked={filters.when === w.value} onChange={() => set({ when: w.value })} />)}
            {filters.when === "DATE" && <Input type="date" aria-label="Date" value={filters.date ?? ""} onChange={(e) => set({ date: e.target.value })} />}
            <Checkbox label="Starting soon" checked={!!filters.startingSoon} onChange={() => set({ startingSoon: !filters.startingSoon })} />
            <p className="text-caption">Dates are auction dates, in your time zone.</p>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-label">Reach</legend>
            {REACH.map((r) => <Radio key={r.value} name="au-reach" label={r.label} checked={(filters.reach ?? "ALL") === r.value} onChange={() => set({ reach: r.value })} />)}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-label">How people take part</legend>
            {(["IN_PERSON", "ONLINE"] as const).map((d) => (
              <Checkbox key={d} label={d === "ONLINE" ? "Online" : "In person"} checked={!filters.delivery || filters.delivery.includes(d)}
                onChange={() => { const cur = filters.delivery ?? ["IN_PERSON", "ONLINE"]; const next = toggle(cur, d); set({ delivery: next.length === 2 || next.length === 0 ? undefined : next }); }} />
            ))}
            <p className="text-caption">In person and online auctions show under both.</p>
          </fieldset>
          <Field label="Distance" htmlFor="au-radius" hint={radiusApplies ? undefined : "Choose a city to filter by distance."}>
            <Select id="au-radius" disabled={!radiusApplies} value={filters.radiusKm ?? ""} onChange={(e) => set({ radiusKm: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">Any distance</option>
              {RADII.map((r) => <option key={r} value={r}>Within {r} km</option>)}
            </Select>
          </Field>
          {Object.keys(first?.areaCounts ?? {}).length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-label">Area</legend>
              {Object.entries(first!.areaCounts).map(([a, n]) => <Checkbox key={a} label={`${a} (${n})`} checked={!!filters.areas?.includes(a)} onChange={() => set({ areas: toggle(filters.areas, a) })} />)}
            </fieldset>
          )}
          <Field label="Business category" htmlFor="au-bizcat" hint="The kind of business holding the auction.">
            {/* TODO(spec): Rule 5.7.6 asks for type-ahead over the category tree; plain text match until the category search endpoint is wired here. */}
            <Input id="au-bizcat" value={filters.businessCategory ?? ""} onChange={(e) => set({ businessCategory: e.target.value || undefined })} placeholder="e.g. Bakery" />
          </Field>
        </div>
      </Drawer>
    </div>
  );
}
