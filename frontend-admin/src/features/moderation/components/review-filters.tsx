"use client";

import { Select } from "@/components/ui";
import { COUNTRIES, FEATURE_LABELS } from "@/constants/geo";
import type { Feature, ReviewFilters, Threshold } from "@/types/moderation";

/** AP 4.2: filter by feature, threshold (A or B) and country. Nothing else. */
export function ReviewFiltersBar({ value, onChange }: { value: ReviewFilters; onChange: (f: ReviewFilters) => void }) {
  return (
    <div className="flex flex-wrap gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card">
      <label className="min-w-40 flex-1">
        <span className="sr-only">Feature</span>
        <Select value={value.feature ?? ""} onChange={(e) => onChange({ ...value, feature: (e.target.value || undefined) as Feature | undefined })}>
          <option value="">All features</option>
          {Object.entries(FEATURE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <label className="min-w-36 flex-1">
        <span className="sr-only">Threshold</span>
        <Select value={value.threshold ?? ""} onChange={(e) => onChange({ ...value, threshold: (e.target.value || undefined) as Threshold | undefined })}>
          <option value="">Threshold A and B</option>
          <option value="A">Threshold A</option>
          <option value="B">Threshold B</option>
        </Select>
      </label>
      <label className="min-w-40 flex-1">
        <span className="sr-only">Country</span>
        <Select value={value.country ?? ""} onChange={(e) => onChange({ ...value, country: e.target.value || undefined })}>
          <option value="">All countries</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}
