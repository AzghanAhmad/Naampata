"use client";

import { Tabs } from "@/components/ui";
import type { AnalyticsWindow } from "@/types/analytics";

/** AP 12.2: one fixed set of windows. No custom ranges. */
export const WINDOWS: { value: AnalyticsWindow; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "12m", label: "12 months" },
  { value: "all", label: "All time" },
];

export function WindowPicker({ value, onChange }: { value: AnalyticsWindow; onChange: (w: AnalyticsWindow) => void }) {
  return <Tabs<AnalyticsWindow> variant="pill" value={value} onChange={onChange} items={WINDOWS} />;
}
