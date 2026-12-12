"use client";

import { useQuery } from "@tanstack/react-query";
import { CategorySelectOptions, Checkbox, Field, Input, Select } from "@/components/ui";
import { categoryService } from "@/services/category.service";
import { useCategories } from "@/hooks/use-categories";
import { DEFAULT_RADIUS_KM, PRICE_RANGES, RADII, RADIUS_MAX_KM, RADIUS_MIN_KM, type BusinessSearchFilters } from "./search-params";
import { SELLS_TO, WORK_MODE_GROUPS } from "@/features/business/lib/listing-helpers";
import { SEARCH_EXTRA_FILTERS_AVAILABLE } from "@/constants/features";
import type { SearchFacets } from "@/types/search";

type SearchFilters = BusinessSearchFilters;

/** S 4.5.8: below this many options a zero-result value is hidden; at or above it, all stay shown but cannot be picked. */
export const HIDE_ZERO_RESULT_THRESHOLD = 200;

/** The complete BL 9.17 / Search S filter list. No rating filter exists, on purpose (BL 9.17.2). */
export function FilterPanel({ filters, onChange, radiusEnabled, hasCity, facets }: { filters: SearchFilters; onChange: (f: SearchFilters) => void; radiusEnabled: boolean; hasCity: boolean; facets?: SearchFacets }) {
  const categories = useCategories();
  const amenities = useQuery({ queryKey: ["amenities"], queryFn: categoryService.amenityGroups });
  const set = <K extends keyof SearchFilters>(k: K, v: SearchFilters[K]) => onChange({ ...filters, [k]: v });
  const toggle = (k: "priceRange" | "amenities" | "workModes" | "sellsTo", v: string) => {
    const cur = (filters[k] ?? []) as string[];
    onChange({ ...filters, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };

  /** A value that would give no results (S 4.5.8). One already picked is never counted as empty so it can be removed. */
  const none = (group: "priceRange" | "amenities" | "workModes" | "sellsTo", value: string) => !!facets && !(filters[group] as string[] | undefined)?.includes(value) && (facets[group][value] ?? 0) === 0;
  /** Hidden when its filter has fewer than 200 options; price ranges are only greyed (client decision). */
  const hide = (group: "amenities" | "workModes" | "sellsTo", value: string, optionCount: number) => optionCount < HIDE_ZERO_RESULT_THRESHOLD && none(group, value);
  const noExp = (years: "5" | "10") => !!facets && filters.experience !== Number(years) && facets.experience[years] === 0;
  const workOptions = WORK_MODE_GROUPS.flatMap((g) => g.options);
  const visible = (group: "amenities" | "workModes" | "sellsTo", options: readonly string[], total = options.length) => options.filter((o) => !hide(group, o, total));
  const openNowHidden = !!facets && !filters.openNow && facets.openNow === 0;
  const onlineHidden = !!facets && !filters.onlineNow && facets.openNow === 0;
  const showExp5 = !noExp("5");
  const showExp10 = !noExp("10");

  return (
    <div className="space-y-6">
      <Checkbox
        name="others"
        label="Include businesses from other cities"
        description="Businesses elsewhere that serve your place."
        checked={filters.includeOtherCities}
        onChange={(e) => set("includeOtherCities", e.target.checked)}
      />

      <Field label="Category" htmlFor="f-cat">
        <Select id="f-cat" value={filters.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || undefined)}>
          <option value="">Any category</option>
          <CategorySelectOptions categories={categories.data ?? []} />
        </Select>
      </Field>

      {!openNowHidden && <Checkbox name="open" label="Open now" checked={!!filters.openNow} onChange={(e) => set("openNow", e.target.checked || undefined)} />}
      {SEARCH_EXTRA_FILTERS_AVAILABLE && !onlineHidden && <Checkbox name="online" label="Online now" checked={!!filters.onlineNow} onChange={(e) => set("onlineNow", e.target.checked || undefined)} />}

      {/* Greyed, never hidden, with the hint, when the radius cannot apply (S 3.4.6). Kilometres only (Rulebook 7.7). */}
      <Field label="Distance" htmlFor="f-radius" hint={radiusEnabled ? "Default 10 km. Pick a step or type 1 to 50." : "Choose a place to sort by distance."}>
        <div className="flex gap-2">
          <Select id="f-radius" disabled={!radiusEnabled} value={filters.radiusKm && (RADII as readonly number[]).includes(filters.radiusKm) ? filters.radiusKm : filters.radiusKm ? "custom" : ""} onChange={(e) => set("radiusKm", e.target.value && e.target.value !== "custom" && Number(e.target.value) !== DEFAULT_RADIUS_KM ? Number(e.target.value) : undefined)}>
            <option value="">{DEFAULT_RADIUS_KM} km (default)</option>
            {RADII.filter((r) => r !== DEFAULT_RADIUS_KM).map((r) => (
              <option key={r} value={r}>{r} km</option>
            ))}
            {filters.radiusKm && !(RADII as readonly number[]).includes(filters.radiusKm) && <option value="custom">{filters.radiusKm} km</option>}
          </Select>
          <Input
            aria-label="Custom radius in kilometres"
            type="number"
            inputMode="numeric"
            min={RADIUS_MIN_KM}
            max={RADIUS_MAX_KM}
            placeholder="km"
            className="w-20"
            disabled={!radiusEnabled}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value));
              if (e.target.value && n >= RADIUS_MIN_KM && n <= RADIUS_MAX_KM) set("radiusKm", n === DEFAULT_RADIUS_KM ? undefined : n);
            }}
          />
        </div>
      </Field>

      {/* Area shows only when the viewer has exactly one city (Rulebook 4.4.14.9). */}
      {SEARCH_EXTRA_FILTERS_AVAILABLE && hasCity && (
        <Field label="Area" htmlFor="f-area">
          <Input id="f-area" placeholder="e.g. Downtown" maxLength={60} value={filters.area ?? ""} onChange={(e) => set("area", e.target.value || undefined)} />
        </Field>
      )}

      <fieldset className="space-y-2.5">
        <legend className="mb-2 text-label">Price range</legend>
        {PRICE_RANGES.map((p) => (
          <Checkbox key={p.value} id={`price-${p.value}`} label={p.label} disabled={none("priceRange", p.value)} checked={filters.priceRange?.includes(p.value) ?? false} onChange={() => toggle("priceRange", p.value)} />
        ))}
      </fieldset>

      {SEARCH_EXTRA_FILTERS_AVAILABLE && (showExp5 || showExp10) && <Field label="Experience" htmlFor="f-exp">
        <Select id="f-exp" value={filters.experience ?? ""} onChange={(e) => set("experience", e.target.value ? (Number(e.target.value) as 5 | 10) : undefined)}>
          <option value="">Any</option>
          {showExp5 && <option value="5">5+ years</option>}
          {showExp10 && <option value="10">10+ years</option>}
        </Select>
      </Field>}

      {SEARCH_EXTRA_FILTERS_AVAILABLE && amenities.data?.map((g) => {
        const total = amenities.data!.reduce((n, x) => n + x.options.length, 0);
        const opts = visible("amenities", g.options, total);
        if (!opts.length) return null;
        return (
          <fieldset key={g.group} className="space-y-2.5">
            <legend className="mb-2 text-label">{g.group}</legend>
            {opts.map((o) => (
              <Checkbox key={o} id={`am-${o}`} label={o} disabled={none("amenities", o)} checked={filters.amenities?.includes(o) ?? false} onChange={() => toggle("amenities", o)} />
            ))}
          </fieldset>
        );
      })}
      {SEARCH_EXTRA_FILTERS_AVAILABLE && visible("workModes", workOptions).length > 0 && <fieldset className="space-y-2.5">
        <legend className="mb-2 text-label">How they work</legend>
        {visible("workModes", workOptions).map((o) => (
          <Checkbox key={o} id={`work-${o}`} label={o} disabled={none("workModes", o)} checked={filters.workModes?.includes(o) ?? false} onChange={() => toggle("workModes", o)} />
        ))}
      </fieldset>}
      {SEARCH_EXTRA_FILTERS_AVAILABLE && visible("sellsTo", SELLS_TO).length > 0 && <fieldset className="space-y-2.5">
        <legend className="mb-2 text-label">Who they sell to</legend>
        {visible("sellsTo", SELLS_TO).map((o) => (
          <Checkbox key={o} id={`sells-${o}`} label={o} disabled={none("sellsTo", o)} checked={filters.sellsTo?.includes(o) ?? false} onChange={() => toggle("sellsTo", o)} />
        ))}
      </fieldset>}
    </div>
  );
}
