"use client";

import Link from "next/link";
import { EyeOff } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Card } from "@/components/ui";
import { DecisionSource } from "@/components/admin/decision-source";
import { useRuleHidden } from "@/features/moderation/hooks/use-queues";
import { DecisionActions } from "@/features/moderation/components/decision-actions";
import { FEATURE_LABELS } from "@/constants/geo";
import { RULE_HIDDEN_TARGET_HOURS } from "@/constants/reasons";
import { formatDateTime, hoursSince } from "@/lib/format";

export default function RuleHiddenPage() {
  const query = useRuleHidden();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      {/* TODO(spec): AP 4.2 point 8 names no actions for Rule-Hidden; Clear (return visible) and Remove are offered. */}
      <PageHeader title="Rule-Hidden" description={`Items hidden by a word-list change. Target: a decision within ${RULE_HIDDEN_TARGET_HOURS} hours (Rulebook 3.7.3). Paid days are paused while hidden.`} />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "Nothing rule-hidden", icon: <EyeOff className="h-6 w-6" /> }}>
        {(rows) => (
          <div className="space-y-4">
            {rows.map((r) => {
              const age = hoursSince(r.hiddenAt);
              return (
                <Card key={r.id} as="article" className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="mb-1.5 flex gap-1.5">
                        <Badge tone="navy">{FEATURE_LABELS[r.feature]}</Badge>
                        <DecisionSource automatic />
                        <Badge tone={age > RULE_HIDDEN_TARGET_HOURS ? "danger" : "warning"}>
                          {age} h of {RULE_HIDDEN_TARGET_HOURS} h target
                        </Badge>
                      </div>
                      <h2 className="text-card-title">{r.itemTitle}</h2>
                      <p className="mt-1 text-sm">
                        Matched “<strong>{r.matchedEntry}</strong>” on the {r.listName} list
                      </p>
                      <p className="mt-1 text-caption">Hidden {formatDateTime(r.hiddenAt)}</p>
                    </div>
                    <Link href={r.targetHref} className="text-sm font-medium text-navy-700 hover:text-brand-700">
                      Open detail
                    </Link>
                  </div>
                  <div className="mt-4 border-t border-line pt-3.5">
                    <DecisionActions queue="rule_hidden" itemId={r.id} itemLabel={r.itemTitle} actions={[{ action: "clear" }, { action: "remove" }]} />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
