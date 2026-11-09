"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { FilterBar } from "@/components/analytics/filter-bar";
import { Select } from "@/components/ui";
import { ANALYTICS_SECTIONS } from "@/constants/analytics";
import { usePermission } from "@/hooks/use-permission";
import { AnalyticsSectionView } from "@/features/analytics/components/analytics-section-view";
import { cn } from "@/lib/cn";
import type { AnalyticsFilters } from "@/types/analytics";

function AnalyticsScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const canMoney = usePermission("VIEW_MONEY_REPORTS");
  const current = ANALYTICS_SECTIONS.find((s) => s.id === params.get("section")) ?? ANALYTICS_SECTIONS[1];
  const [filters, setFilters] = useState<AnalyticsFilters>({ window: "30d" });
  const go = (id: string) => router.replace(`/analytics?section=${id}`, { scroll: false });

  return (
    <>
      <PageHeader title="Analytics" description="Read-only. Built from data NAAMPATA already stores; nothing adds new tracking. Any split below 5 shows “Fewer than 5”." />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Analytics sections" className="lg:sticky lg:top-24 lg:self-start">
          <label className="lg:hidden">
            <span className="sr-only">Section</span>
            <Select value={current.id} onChange={(e) => go(e.target.value)}>
              {ANALYTICS_SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}{s.money && !canMoney ? " (Super Admin only)" : ""}</option>)}
            </Select>
          </label>
          <ul className="hidden space-y-0.5 lg:block">
            {ANALYTICS_SECTIONS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  aria-current={s.id === current.id ? "page" : undefined}
                  className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm", s.id === current.id ? "bg-navy-900 font-medium text-white" : "text-ink hover:bg-navy-50")}
                >
                  {s.label}
                  {s.money && !canMoney && <Lock className="h-3.5 w-3.5 opacity-60" aria-label="Super Admin only" />}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-5">
          <FilterBar value={filters} onChange={setFilters} usable={current.filters} />
          <AnalyticsSectionView key={current.id} def={current} filters={filters} />
        </div>
      </div>
    </>
  );
}

export default function AnalyticsPage() {
  return (
    <RequirePermission permission="VIEW_REPORTS">
      <Suspense>
        <AnalyticsScreen />
      </Suspense>
    </RequirePermission>
  );
}
