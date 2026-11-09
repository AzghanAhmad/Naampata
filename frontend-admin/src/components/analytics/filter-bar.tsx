"use client";

import { Select, Tooltip } from "@/components/ui";
import { BUSINESS_CATEGORIES, CITIES, COUNTRIES } from "@/constants/geo";
import { cn } from "@/lib/cn";
import type { AnalyticsFilters, FilterKey, PlanFilter, PlatformFilter } from "@/types/analytics";
import { WindowPicker } from "./window-picker";

/**
 * AP 12.10: one filter bar, built once and reused by every report.
 * Filters a report cannot use are shown greyed, never hidden.
 */
export function FilterBar({ value, onChange, usable }: { value: AnalyticsFilters; onChange: (f: AnalyticsFilters) => void; usable: FilterKey[] }) {
  const set = <K extends keyof AnalyticsFilters>(k: K, v: AnalyticsFilters[K]) => onChange({ ...value, [k]: v });
  const field = (key: FilterKey, label: string, control: React.ReactNode) => {
    const enabled = usable.includes(key);
    const body = <label className={cn("min-w-36 flex-1", !enabled && "opacity-50")}><span className="sr-only">{label}</span>{control}</label>;
    return enabled ? <div key={key} className="flex min-w-36 flex-1">{body}</div> : <Tooltip key={key} content="This report cannot use this filter"><div className="flex min-w-36 flex-1">{body}</div></Tooltip>;
  };
  const cities = CITIES.filter((c) => !value.country || c.countryCode === value.country);

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-card">
      <div className="flex flex-wrap gap-2">
        {field("country", "Country", (
          <Select disabled={!usable.includes("country")} value={value.country ?? ""} onChange={(e) => onChange({ ...value, country: e.target.value || undefined, city: undefined })}>
            <option value="">All countries</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </Select>
        ))}
        {field("city", "City", (
          <Select disabled={!usable.includes("city")} value={value.city ?? ""} onChange={(e) => set("city", e.target.value || undefined)}>
            <option value="">All cities</option>
            {cities.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </Select>
        ))}
        {field("category", "Business category", (
          <Select disabled={!usable.includes("category")} value={value.category ?? ""} onChange={(e) => set("category", e.target.value || undefined)}>
            <option value="">All categories</option>
            {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        ))}
        {field("plan", "Plan", (
          <Select disabled={!usable.includes("plan")} value={value.plan ?? ""} onChange={(e) => set("plan", (e.target.value || undefined) as PlanFilter | undefined)}>
            <option value="">All plans</option>
            <option value="Free">Free</option>
            <option value="Paid monthly">Paid monthly</option>
            <option value="Paid yearly">Paid yearly</option>
          </Select>
        ))}
        {field("platform", "Platform", (
          <Select disabled={!usable.includes("platform")} value={value.platform ?? ""} onChange={(e) => set("platform", (e.target.value || undefined) as PlatformFilter | undefined)}>
            <option value="">All platforms</option>
            <option value="app">App</option>
            <option value="web app">Web app</option>
            <option value="website">Website</option>
          </Select>
        ))}
      </div>
      <WindowPicker value={value.window} onChange={(w) => set("window", w)} />
    </div>
  );
}
