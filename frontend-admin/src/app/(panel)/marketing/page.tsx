"use client";

import { useState } from "react";
import { MailPlus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { Button, DataTable, Tabs, type Column } from "@/components/ui";
import { useMarketingStatus, useNewsEmails } from "@/features/marketing/hooks/use-marketing";
import { NewsComposer } from "@/features/marketing/components/news-composer";
import { MarketingSettings } from "@/features/marketing/components/marketing-settings";
import { COUNTRY_NAME } from "@/constants/geo";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { NewsEmail } from "@/types/marketing";

function audienceLabel(e: NewsEmail) {
  switch (e.audience.kind) {
    case "all": return "All opted-in";
    case "owners": return "Business owners only";
    case "others": return "Everyone else only";
    case "countries": return e.audience.countries.map((c) => COUNTRY_NAME[c] ?? c).join(", ");
  }
}

const columns: Column<NewsEmail>[] = [
  { key: "subject", header: "Subject", primary: true, cell: (e) => <span className="font-medium">{e.subject}</span> },
  { key: "who", header: "Who", cell: audienceLabel },
  { key: "reached", header: "Reached", cell: (e) => (e.reached === null ? "—" : e.state === "Sending" ? `${formatNumber(e.reached)} so far` : e.state === "Stopped" ? `${formatNumber(e.reached)} (stopped; the rest not sent)` : formatNumber(e.reached)) },
  { key: "sender", header: "Sender", cell: (e) => e.sender, hideable: true },
  { key: "time", header: "Time", cell: (e) => formatDateTime(e.sentAt ?? e.updatedAt), sortValue: (e) => e.sentAt ?? e.updatedAt },
  { key: "state", header: "State", cell: (e) => <StateBadge state={e.state} /> },
];

type Tab = "news" | "settings";

export default function MarketingPage() {
  const [tab, setTab] = useState<Tab>("news");
  const [composing, setComposing] = useState(false);
  const emails = useNewsEmails();
  const status = useMarketingStatus();
  return (
    <RequirePermission permission="MANAGE_MARKETING_EMAIL">
      <PageHeader
        title="Marketing Email"
        description="Only to people who said yes. Links may only go to naampata.com. Every send is logged and copied to the other Super Admins."
        actions={tab === "news" && !composing ? <Button variant="primary" onClick={() => setComposing(true)}><MailPlus className="h-4 w-4" aria-hidden /> New news email</Button> : undefined}
      />
      <Tabs<Tab> className="mb-5" value={tab} onChange={setTab} items={[{ value: "news", label: "News emails" }, { value: "settings", label: "Settings & state" }]} />
      {tab === "news" &&
        (composing ? (
          <QueryBoundary query={status}>
            {(s) => (
              <div className="space-y-3">
                <Button variant="ghost" size="sm" onClick={() => setComposing(false)}>← Back to sent emails</Button>
                <NewsComposer status={s} onDone={() => setComposing(false)} />
              </div>
            )}
          </QueryBoundary>
        ) : (
          <DataTable columns={columns} rows={emails.data} rowKey={(e) => e.id} loading={emails.isPending} error={emails.isError} onRetry={() => emails.refetch()} caption="News emails" empty={{ title: "No news emails yet" }} />
        ))}
      {tab === "settings" && <QueryBoundary query={status}>{(s) => <MarketingSettings status={s} />}</QueryBoundary>}
    </RequirePermission>
  );
}
