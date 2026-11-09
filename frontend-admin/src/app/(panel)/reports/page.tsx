"use client";

import Link from "next/link";
import { ChevronRight, FileText, Lock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Badge, Card } from "@/components/ui";
import { REPORTS } from "@/constants/reports";
import { usePermission } from "@/hooks/use-permission";

export default function ReportsPage() {
  const canMoney = usePermission("VIEW_MONEY_REPORTS");
  return (
    <RequirePermission permission="VIEW_REPORTS">
      <PageHeader title="Reports" description="Passive reports. Nothing waits on these; look when you need to." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className="group">
            <Card className="flex h-full items-start gap-3 p-4 transition-shadow group-hover:shadow-raised">
              <span className="rounded-lg bg-navy-50 p-2 text-navy-700"><FileText className="h-4 w-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {r.title}
                  {r.money && !canMoney && <Badge tone="navy"><Lock className="h-3 w-3" aria-hidden /> Super Admin only</Badge>}
                </span>
                <span className="mt-0.5 block text-caption">{r.description}</span>
                <span className="mt-1 block text-xs text-muted">{r.source}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted group-hover:text-brand-600" aria-hidden />
            </Card>
          </Link>
        ))}
      </div>
    </RequirePermission>
  );
}
