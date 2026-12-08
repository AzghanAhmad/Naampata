"use client";

import { useQuery } from "@tanstack/react-query";
import { Select } from "@/components/ui";
import { placesService } from "@/services/places.service";
import { FEATURE_LABELS } from "@/constants/geo";
import type { Feature, ReviewFilters, Threshold } from "@/types/moderation";

/** The kinds of item a report can be about. */
const FEATURES: Feature[] = ["listing", "offer", "event", "auction", "opportunity", "request", "review", "chat"];

const STATUSES: { value: NonNullable<ReviewFilters["status"]>; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "ESCALATED", label: "Escalated" },
];

/** Filter the review queue by what was reported and where the report stands. Changing a filter returns to page 1. */
export function ReviewFiltersBar({ value, onChange }: { value: ReviewFilters; onChange: (f: ReviewFilters) => void }) {
  const countries = useQuery({ queryKey: ["places", "countries"], queryFn: () => placesService.countries(), staleTime: 10 * 60_000, refetchInterval: false });
  return (
    <div className="flex flex-wrap gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card">
      <label className="min-w-40 flex-1">
        <span className="sr-only">What was reported</span>
        <Select value={value.feature ?? ""} onChange={(e) => onChange({ ...value, page: 1, feature: (e.target.value || undefined) as Feature | undefined })}>
          <option value="">All kinds of item</option>
          {FEATURES.map((k) => (
            <option key={k} value={k}>
              {FEATURE_LABELS[k]}
            </option>
          ))}
        </Select>
      </label>
      <label className="min-w-36 flex-1">
        <span className="sr-only">Report status</span>
        <Select value={value.status ?? "OPEN"} onChange={(e) => onChange({ ...value, page: 1, status: e.target.value as NonNullable<ReviewFilters["status"]> })}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="min-w-36 flex-1">
        <span className="sr-only">Threshold</span>
        <Select value={value.threshold ?? ""} onChange={(e) => onChange({ ...value, page: 1, threshold: (e.target.value || undefined) as Threshold | undefined })}>
          <option value="">Any threshold</option>
          <option value="A">Threshold A</option>
          <option value="B">Threshold B</option>
        </Select>
      </label>
      <label className="min-w-40 flex-1">
        <span className="sr-only">Country</span>
        <Select value={value.country ?? ""} onChange={(e) => onChange({ ...value, page: 1, country: e.target.value || undefined })}>
          <option value="">All countries</option>
          {(countries.data ?? []).map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}
