"use client";

import Link from "next/link";
import { Link2Off } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoSourceNotice } from "@/components/admin/no-source-notice";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Card } from "@/components/ui";
import { DecisionSource } from "@/components/admin/decision-source";
import { useDeadLinks } from "@/features/moderation/hooks/use-queues";
import { DecisionActions } from "@/features/moderation/components/decision-actions";
import { FEATURE_LABELS } from "@/constants/geo";
import { daysSince, formatDate } from "@/lib/format";

export default function DeadLinksPage() {
  const query = useDeadLinks();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader title="Dead Links" description="Links still broken after 7 days. Remove ends the item and records a violation only when the link is unsafe. Leave hidden changes nothing." />
      <NoSourceNotice what="The platform has no link checker yet, so no link is marked broken." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No dead links waiting", icon: <Link2Off className="h-6 w-6" /> }}>
        {(rows) => (
          <div className="space-y-4">
            {rows.map((d) => (
              <Card key={d.id} as="article" className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex gap-1.5">
                      <Badge tone="navy">{FEATURE_LABELS[d.feature]}</Badge>
                      <DecisionSource automatic />
                      {d.unsafe ? <Badge tone="danger">Unsafe link</Badge> : <Badge>Dead only</Badge>}
                    </div>
                    <h2 className="text-card-title">{d.itemTitle}</h2>
                    <p className="mt-1 truncate font-mono text-xs text-muted">{d.url}</p>
                    <p className="mt-1 text-caption">
                      Broken since {formatDate(d.brokenSince)} ({daysSince(d.brokenSince)} days)
                    </p>
                  </div>
                  <Link href={d.targetHref} className="text-sm font-medium text-navy-700 hover:text-brand-700">
                    Open detail
                  </Link>
                </div>
                <div className="mt-4 border-t border-line pt-3.5">
                  <DecisionActions queue="dead_links" itemId={d.id} itemLabel={d.itemTitle} actions={[{ action: "dead_link_remove" }, { action: "leave_hidden" }]} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
