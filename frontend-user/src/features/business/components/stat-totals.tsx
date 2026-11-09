"use client";

import { useState } from "react";
import { CardSkeleton, ErrorState, Tabs } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import type { TimeWindow } from "@/types/common";
import { useListingStats } from "../hooks/use-business";
import { StatTile } from "./primitives";

const windows = [
  { value: "7d" as const, label: "7 days" },
  { value: "30d" as const, label: "30 days" },
  { value: "all" as const, label: "All time" },
];

/** BL 12.2 / Rulebook 9.3.2: four whole-number totals per window. No charts, trends or percentages. */
export function StatTotals() {
  const [w, setW] = useState<TimeWindow>("7d");
  const q = useListingStats(w);
  return (
    <div className="space-y-4">
      <Tabs items={windows} value={w} onChange={setW} variant="pill" className="w-fit" />
      {q.isPending ? (
        <CardSkeleton lines={2} />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Views" value={formatNumber(q.data.views)} hint="Private to you" />
          <StatTile label="Saves" value={formatNumber(q.data.saves)} hint="Public count" />
          <StatTile label="Shares" value={formatNumber(q.data.shares)} hint="Public count" />
          <StatTile label="Contacts" value={formatNumber(q.data.contacts)} hint="Public count" />
        </div>
      )}
      {/* BL 12.4 and BL 4A.5.8: one line each, so nobody reads taps as customers or shares as reach. */}
      <p className="text-caption">A contact is a tap, not a customer.</p>
      <p className="text-caption">A share is counted once per tap, not per person who opens the link.</p>
    </div>
  );
}
