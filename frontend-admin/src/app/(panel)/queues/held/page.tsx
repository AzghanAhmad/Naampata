"use client";

import Link from "next/link";
import { Hourglass } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoSourceNotice } from "@/components/admin/no-source-notice";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Card } from "@/components/ui";
import { useHeld } from "@/features/moderation/hooks/use-queues";
import { DecisionActions, type ActionSpec } from "@/features/moderation/components/decision-actions";
import { FEATURE_LABELS } from "@/constants/geo";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { HeldItem, HeldKind } from "@/types/moderation";

const KIND_LABEL: Record<HeldKind, string> = {
  held: "Held item",
  outage: "Outage hold",
  profile_change: "Held profile change",
  held_deletion: "Held deletion",
};

/** Rulebook 10.10.2.1: a held deletion offers Release only; a profile change needs its own key. */
function actionsFor(item: HeldItem): ActionSpec[] {
  if (item.kind === "held_deletion") return [{ action: "release" }];
  const permission = item.kind === "profile_change" ? "DECIDE_PROFILE_CHANGE" : undefined;
  return [
    { action: "release", permission },
    { action: "refuse", permission },
  ];
}

export default function HeldItemsPage() {
  const query = useHeld();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader title="Held Items" description="Outage holds, held items, held deletions and impersonation-held profile changes. Release or refuse, one at a time." />
      <NoSourceNotice what="The platform does not hold items for outages, profile changes or deletions yet." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "Nothing is held", icon: <Hourglass className="h-6 w-6" /> }}>
        {(items) => (
          <div className="space-y-4">
            {items.map((item) => (
              <Card key={item.id} as="article" className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-1.5 flex flex-wrap gap-1.5">
                      <Badge tone="warning">{KIND_LABEL[item.kind]}</Badge>
                      <Badge tone="navy">{FEATURE_LABELS[item.feature]}</Badge>
                      {item.daysOnItem === 0 && item.kind === "held" && <Badge>No days — goes Live hidden until days are bought</Badge>}
                    </div>
                    <h2 className="text-card-title">{item.title}</h2>
                    <p className="mt-1 text-sm text-ink">{item.holdReason}</p>
                    <p className="mt-1 text-caption">
                      <Link href={`/accounts/${item.accountId}`} className="text-navy-700 hover:text-brand-700">{item.accountName}</Link> · held since {formatDateTime(item.heldSince)} ({timeAgo(item.heldSince)})
                    </p>
                  </div>
                  <Link href={item.targetHref} className="text-sm font-medium text-navy-700 hover:text-brand-700">
                    Open detail
                  </Link>
                </div>
                <div className="mt-4 border-t border-line pt-3.5">
                  <DecisionActions queue="held" itemId={item.id} itemLabel={item.title} actions={actionsFor(item)} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
