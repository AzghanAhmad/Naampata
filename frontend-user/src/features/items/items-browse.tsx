"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Crosshair, SlidersHorizontal, X } from "lucide-react";
import { Button, Checkbox, Drawer, EmptyState, ErrorState, Field, Input, LoadMore, Radio, Select, Skeleton } from "@/components/ui";
import { resultCount } from "@/lib/format";
import { itemService } from "@/services/item.service";
import { ITEM_LABELS, ITEM_SORTS, ITEM_SORT_LABEL, OPPORTUNITY_TYPES, type ItemBrowseParams, type ItemSort, type LatLng, type ReachFilter, type SharedItemKind, type WhenFilter } from "@/types/item";
import { PlacePicker } from "./auctions-browse";
import { ItemCard } from "./item-card";
import { boType } from "./lib/opportunity-fields";
import { browserZone } from "./lib/time";

type DeliveryValue = "IN_PERSON" | "WE_COME_TO_YOU" | "ONLINE";
const WHEN: { value: WhenFilter; label: string }[] = [
  { value: "TODAY", label: "Today" }, { value: "TOMORROW", label: "Tomorrow" }, { value: "WEEK", label: "This week" }, { value: "DATE", label: "Pick a date" },
];
const DELIVERY: Record<"OFFER" | "EVENT", { value: DeliveryValue; label: string }[]> = {
  OFFER: [{ value: "IN_PERSON", label: "In person" }, { value: "WE_COME_TO_YOU", label: "We come to you" }, { value: "ONLINE", label: "Online" }],
  EVENT: [{ value: "IN_PERSON", label: "In person" }, { value: "ONLINE", label: "Online" }],
};
const RADII = [1, 5, 10, 25, 50]; // Rule 7.7
const SEARCH_HINT: Record<SharedItemKind, string> = { OFFER: "Search offers, e.g. birthday cake", EVENT: "Search events, e.g. workshop", OPPORTUNITY: "Search opportunities, e.g. franchise" };

type Filters = Omit<ItemBrowseParams, "q" | "placeId" | "gps" | "sort" | "viewerZone" | "cursor">;
const toggle = <T,>(list: T[] | undefined, v: T) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);

/**
 * OF 9 / EV 9 / BO 9 browse screen for one feature: its own tab (Rule 5.1.1), Live items with paid days and no
 * hiding flag only. Each feature gets its own filters, chips and sorts; rating is a sort, never a filter (S 4.5.5).
 * TODO(spec): the specs define no URL for these tabs; the routes that render this are not built.
 */
export function ItemsBrowse({ kind, hrefForItem }: { kind: SharedItemKind; hrefForItem?: (id: string) => string | undefined }) {
  const plural = ITEM_LABELS[kind].segment; // "offers" | "events" | "opportunities"
  const cfg = ITEM_SORTS[kind];
  const [q, setQ] = useState("");
  const [placeId, setPlaceId] = useState<string>();
  const [gps, setGps] = useState<LatLng>();
  const [gpsMsg, setGpsMsg] = useState<string>();
  const [sort, setSort] = useState<ItemSort>();
  const [filters, setFilters] = useState<Filters>({ reach: "ALL" });
  const [panel, setPanel] = useState(false);
  const zone = useMemo(() => browserZone(), []);
  // Rule 5.8 / 5.8.1: each feature's own default; Relevance takes over while text is typed.
  const effectiveSort: ItemSort = sort ?? (q.trim() ? "RELEVANCE" : cfg.default);
  const params: ItemBrowseParams = { ...filters, q: q.trim() || undefined, placeId, gps, sort: effectiveSort, viewerZone: zone };

  const query = useInfiniteQuery({
    queryKey: ["items", kind, "browse", params],
    queryFn: ({ pageParam }) => itemService.browseItems(kind, { ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const first = query.data?.pages[0];
  const cards = query.data?.pages.flatMap((p) => p.items) ?? [];
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const setOpp = (key: string, v: string) => setFilters((f) => ({ ...f, oppFilters: { ...f.oppFilters, [key]: toggle(f.oppFilters?.[key], v) } }));
  const pickType = (t?: string) => setFilters((f) => ({ ...f, oppType: t, oppFilters: undefined, noInvestment: false, negotiableOnly: false }));
  const typeDef = boType(filters.oppType);

  const REACH: { value: ReachFilter; label: string }[] = [
    { value: "CITY", label: `City ${plural} only` }, { value: "REGIONAL", label: "+ regional" }, { value: "NATIONAL", label: "+ national" }, { value: "ALL", label: "Everything" },
  ];
  const chips: { label: string; clear: () => void }[] = [
    ...(filters.categories ?? []).map((c) => ({ label: c, clear: () => set({ categories: toggle(filters.categories, c) }) })),
    ...Object.entries(filters.oppFilters ?? {}).flatMap(([k, vs]) => vs.map((v) => ({ label: v, clear: () => setOpp(k, v) }))),
    ...(filters.noInvestment ? [{ label: "No investment needed", clear: () => set({ noInvestment: false }) }] : []),
    ...(filters.negotiableOnly ? [{ label: "Negotiable only", clear: () => set({ negotiableOnly: false }) }] : []),
    ...(filters.areas ?? []).map((a) => ({ label: a, clear: () => set({ areas: toggle(filters.areas, a) }) })),
    ...(filters.entry ?? []).map((e) => ({ label: e, clear: () => set({ entry: toggle(filters.entry, e) }) })),
    ...(filters.startingSoon ? [{ label: "Starting soon", clear: () => set({ startingSoon: false }) }] : []),
    ...(filters.activeNow ? [{ label: "Active now", clear: () => set({ activeNow: false }) }] : []),
    ...(filters.endingSoon ? [{ label: "Ending soon", clear: () => set({ endingSoon: false }) }] : []),
    ...(filters.when ? [{ label: filters.when === "DATE" ? filters.date ?? "Pick a date" : WHEN.find((w) => w.value === filters.when)!.label, clear: () => set({ when: undefined, date: undefined }) }] : []),
    ...(filters.reach && filters.reach !== "ALL" ? [{ label: REACH.find((r) => r.value === filters.reach)!.label, clear: () => set({ reach: "ALL" }) }] : []),
    ...(filters.radiusKm ? [{ label: `Within ${filters.radiusKm} km`, clear: () => set({ radiusKm: undefined }) }] : []),
    ...(filters.delivery ? [{ label: filters.delivery.map((x) => DELIVERY.OFFER.find((o) => o.value === x)!.label).join(" or "), clear: () => set({ delivery: undefined }) }] : []),
    ...(filters.businessCategory ? [{ label: filters.businessCategory, clear: () => set({ businessCategory: undefined }) }] : []),
  ];

  function locate() {
    if (!("geolocation" in navigator)) return setGpsMsg("Your browser can't share its location.");
    navigator.geolocation.getCurrentPosition((p) => { setGps({ lat: p.coords.latitude, lng: p.coords.longitude }); setGpsMsg(undefined); }, () => setGpsMsg("Location permission was refused. Choose a place instead."));
  }

  const radiusApplies = !!first?.hasAnchor;
  const quick = (label: string, on: boolean | undefined, flip: () => void) => (
    <Button key={label} size="sm" variant={on ? "navy" : "outline"} aria-pressed={!!on} onClick={flip}>{label}</Button>
  );
  return (
    <div className="space-y-4">
      {/* Rule 4.11.9: persistent while a place is chosen. */}
      {first?.viewingPlace && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-2 text-sm text-navy-900">
          <span>Viewing {first.viewingPlace}</span>
          <Button variant="ghost" size="sm" onClick={() => setPlaceId(undefined)}>Back to my area</Button>
        </div>
      )}
      <div className="grid gap-2 lg:grid-cols-[1fr_1fr_auto]">
        <Input aria-label="What are you looking for?" placeholder={SEARCH_HINT[kind]} value={q} onChange={(e) => setQ(e.target.value)} />
        <PlacePicker value={placeId} onChange={setPlaceId} />
        <Button variant="outline" onClick={locate}><Crosshair className="h-4 w-4" />Use my location</Button>
      </div>
      {gpsMsg && <p className="text-caption">{gpsMsg}</p>}

      {/* BO 9.3 / Rule 5.7.1: All plus the six types as quick chips, single choice. */}
      {kind === "OPPORTUNITY" && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Opportunity type">
          {quick("All", !filters.oppType, () => pickType(undefined))}
          {OPPORTUNITY_TYPES.map((t) => quick(t, filters.oppType === t, () => pickType(filters.oppType === t ? undefined : t)))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setPanel(true)}><SlidersHorizontal className="h-4 w-4" />Filters</Button>
        {kind === "OFFER" && (
          <>
            {quick("Starting soon", filters.startingSoon, () => set({ startingSoon: !filters.startingSoon }))}
            {quick("Active now", filters.activeNow, () => set({ activeNow: !filters.activeNow }))}
            {quick("Ending soon", filters.endingSoon, () => set({ endingSoon: !filters.endingSoon }))}
          </>
        )}
        {kind === "EVENT" && (
          <>
            {WHEN.filter((w) => w.value !== "DATE").map((w) => quick(w.label, filters.when === w.value, () => set({ when: filters.when === w.value ? undefined : w.value, date: undefined })))}
            {quick("Starting soon", filters.startingSoon, () => set({ startingSoon: !filters.startingSoon }))}
          </>
        )}
        {kind === "OPPORTUNITY" && filters.oppType === "Reseller & Agency" && quick("No investment needed", filters.noInvestment, () => set({ noInvestment: !filters.noInvestment }))}
        {kind === "OPPORTUNITY" && filters.oppType === "Business for Sale" && quick("Negotiable only", filters.negotiableOnly, () => set({ negotiableOnly: !filters.negotiableOnly }))}
        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="it-sort" className="text-meta">Sort</label>
          <Select id="it-sort" value={effectiveSort} onChange={(e) => setSort(e.target.value as ItemSort)}>
            {[...(q.trim() ? (["RELEVANCE"] as ItemSort[]) : []), ...cfg.options].map((s) => (
              <option key={s} value={s} disabled={s === "NEAREST" && !first?.hasAnchor}>{ITEM_SORT_LABEL[s]}</option>
            ))}
          </Select>
        </div>
      </div>
      {!first?.hasAnchor && first && <p className="text-caption">Choose a place to sort by distance.</p>}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <span key={c.label} className="inline-flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-1.5 pl-3 text-sm text-navy-900">
              {c.label}<button type="button" aria-label={`Remove ${c.label}`} onClick={c.clear} className="rounded-full p-0.5 hover:bg-navy-100"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          <Button variant="ghost" size="sm" onClick={() => setFilters({ reach: "ALL", oppType: filters.oppType })}>Clear all</Button>
        </div>
      )}

      {first && <p className="text-meta" aria-live="polite">{resultCount(first.total)} {plural}</p>}
      {query.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-72 rounded-2xl" />)}</div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : cards.length === 0 ? (
        <EmptyState title={`No live ${plural} ${first?.viewingPlace ? `in ${first.viewingPlace} ` : ""}yet`} description="Try a wider place or fewer filters." action={placeId ? <Button variant="outline" onClick={() => setPlaceId(undefined)}>Back to my area</Button> : undefined} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => <ItemCard key={c.id} card={c} href={hrefForItem?.(c.id)} />)}
          </div>
          <LoadMore onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage} hasMore={!!query.hasNextPage} />
        </>
      )}

      <Drawer open={panel} onClose={() => setPanel(false)} title="Filters" footer={<Button onClick={() => setPanel(false)}>Show {first ? resultCount(first.total) : ""} {plural}</Button>}>
        <div className="space-y-6">
          {kind !== "OPPORTUNITY" && (
            <fieldset className="space-y-2">
              <legend className="text-label">{ITEM_LABELS[kind].singular} category</legend>
              {/* Counts per category; a category with no result is never offered (Rule 5.7.5). */}
              {Object.entries(first?.categoryCounts ?? {}).map(([cat, n]) => (
                <Checkbox key={cat} label={`${cat} (${n})`} checked={!!filters.categories?.includes(cat)} onChange={() => set({ categories: toggle(filters.categories, cat) })} />
              ))}
            </fieldset>
          )}
          {kind === "OPPORTUNITY" && typeDef && typeDef.filters.map((f) => {
            const counts = Object.entries(first?.optionCounts[f.key] ?? {});
            if (counts.length === 0) return null;
            return (
              <fieldset key={f.key} className="space-y-2">
                <legend className="text-label">{f.label}</legend>
                {f.mode === "reverse" && <p className="text-caption">Tick what you have; you see posts whose partner brings any of it.</p>}
                {counts.map(([opt, n]) => <Checkbox key={opt} label={`${opt} (${n})`} checked={!!filters.oppFilters?.[f.key]?.includes(opt)} onChange={() => setOpp(f.key, opt)} />)}
              </fieldset>
            );
          })}
          {kind === "OPPORTUNITY" && !typeDef && <p className="text-caption">Choose an opportunity type to see its own filters.</p>}
          {kind === "EVENT" && (
            <>
              <fieldset className="space-y-2">
                <legend className="text-label">When</legend>
                {WHEN.map((w) => <Radio key={w.value} name="it-when" label={w.label} checked={filters.when === w.value} onChange={() => set({ when: w.value })} />)}
                {filters.when === "DATE" && <Input type="date" aria-label="Date" value={filters.date ?? ""} onChange={(e) => set({ date: e.target.value })} />}
                <Checkbox label="Starting soon" checked={!!filters.startingSoon} onChange={() => set({ startingSoon: !filters.startingSoon })} />
                <p className="text-caption">Dates are event dates, in your time zone. A multi-day event matches each of its days.</p>
              </fieldset>
              <fieldset className="space-y-2">
                <legend className="text-label">Entry</legend>
                {(["Free", "Paid"] as const).map((e) => <Checkbox key={e} label={e} checked={!!filters.entry?.includes(e)} onChange={() => set({ entry: toggle(filters.entry, e) })} />)}
              </fieldset>
            </>
          )}
          {kind === "OFFER" && (
            <fieldset className="space-y-2">
              <legend className="text-label">Deal dates</legend>
              <Checkbox label="Starting soon" checked={!!filters.startingSoon} onChange={() => set({ startingSoon: !filters.startingSoon })} />
              <Checkbox label="Active now" checked={!!filters.activeNow} onChange={() => set({ activeNow: !filters.activeNow })} />
              <Checkbox label="Ending soon" checked={!!filters.endingSoon} onChange={() => set({ endingSoon: !filters.endingSoon })} />
              <p className="text-caption">These read the deal&apos;s own dates, never when it became visible.</p>
            </fieldset>
          )}
          <fieldset className="space-y-2">
            <legend className="text-label">Reach</legend>
            {REACH.map((r) => <Radio key={r.value} name="it-reach" label={r.label} checked={(filters.reach ?? "ALL") === r.value} onChange={() => set({ reach: r.value })} />)}
          </fieldset>
          {/* BO 9.1 / exception 9: no delivery-type filter for opportunities. */}
          {kind !== "OPPORTUNITY" && (
            <fieldset className="space-y-2">
              <legend className="text-label">{kind === "EVENT" ? "How people attend" : "Delivery type"}</legend>
              {DELIVERY[kind].map((o) => (
                <Checkbox key={o.value} label={o.label} checked={!filters.delivery || filters.delivery.includes(o.value)}
                  onChange={() => { const all = DELIVERY[kind].map((x) => x.value); const next = toggle(filters.delivery ?? all, o.value); set({ delivery: next.length === all.length || next.length === 0 ? undefined : next }); }} />
              ))}
              <p className="text-caption">In person and online items show under both.</p>
            </fieldset>
          )}
          <Field label="Distance" htmlFor="it-radius" hint={radiusApplies ? undefined : "Choose a city or use your location to filter by distance."}>
            <Select id="it-radius" disabled={!radiusApplies} value={filters.radiusKm ?? ""} onChange={(e) => set({ radiusKm: e.target.value ? Number(e.target.value) : undefined })}>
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
          <Field label="Business category" htmlFor="it-bizcat" hint="The kind of business behind it.">
            {/* TODO(spec): Rule 5.7.6 asks for type-ahead over the category tree; plain text match until the category search endpoint is wired here. */}
            <Input id="it-bizcat" value={filters.businessCategory ?? ""} onChange={(e) => set({ businessCategory: e.target.value || undefined })} placeholder="e.g. Bakery" />
          </Field>
        </div>
      </Drawer>
    </div>
  );
}
