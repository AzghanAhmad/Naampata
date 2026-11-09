"use client";

import { useEffect, useState } from "react";
import { hoursSummary } from "@/lib/hours";
import type { OpeningHours } from "@/types/listing";

/**
 * Open / Closed in the business's own zone (BL 4.9.8). Recomputed in the browser because only the viewer's
 * device knows whether it sits in another zone, which adds "(City time)" (BL 4.9.9).
 */
export function HoursStatus({ hours, cityName }: { hours: OpeningHours; cityName: string }) {
  const [summary, setSummary] = useState(() => hoursSummary(hours));
  useEffect(() => {
    setSummary(hoursSummary(hours, new Date(), cityName));
    const t = setInterval(() => setSummary(hoursSummary(hours, new Date(), cityName)), 60_000);
    return () => clearInterval(t);
  }, [hours, cityName]);
  return <p suppressHydrationWarning className={summary.open ? "text-sm font-medium text-success" : "text-sm font-medium text-muted"}>{summary.text}</p>;
}
