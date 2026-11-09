"use client";

import Link from "next/link";
import { Badge, Card, Notice } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { FEATURE_LABELS } from "@/constants/geo";
import { APPEAL_TARGET_DAYS } from "@/constants/reasons";
import { daysSince, formatDate, formatDateTime, hoursSince } from "@/lib/format";
import { useSessionStore } from "@/stores/session.store";
import type { AppealItem } from "@/types/moderation";
import { DecisionActions, type ActionSpec } from "./decision-actions";

const COOLING_HOURS = 24;

/** AP 3.3 / AP 4.3. The original reason is hidden only in the solo-operator case (Rulebook 3.10.3). */
export function AppealCard({ appeal, detailed = false, onDecided }: { appeal: AppealItem; detailed?: boolean; onDecided?: () => void }) {
  const adminId = useSessionStore((s) => s.session?.adminId);
  const waiting = daysSince(appeal.filedAt);
  const late = waiting > APPEAL_TARGET_DAYS;
  const ownDecision = appeal.originalAdminId === adminId;
  const cooling = appeal.soloOperatorCase && hoursSince(appeal.decidedAt) < COOLING_HOURS;

  let disabledReason: string | undefined;
  if (ownDecision && !appeal.soloOperatorCase) disabledReason = "You made the original decision. Another admin must decide this appeal (Rulebook 3.10.2).";
  else if (cooling) disabledReason = `24-hour cooling period: available after ${formatDateTime(new Date(new Date(appeal.decidedAt).getTime() + COOLING_HOURS * 3_600_000).toISOString())}.`;
  const actions: ActionSpec[] = [
    { action: "uphold", disabledReason },
    { action: "overturn", disabledReason },
  ];

  return (
    <Card as="article">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            <Badge tone="navy">{appeal.purchaseBlock ? "Purchase block" : FEATURE_LABELS[appeal.feature]}</Badge>
            <Badge tone={late ? "danger" : "neutral"}>
              {waiting} {waiting === 1 ? "day" : "days"} waiting · target {APPEAL_TARGET_DAYS}
            </Badge>
            {appeal.soloOperatorCase && <Badge tone="info">Solo-operator review</Badge>}
          </div>
          <h2 className="text-card-title">{appeal.title}</h2>
          <p className="mt-0.5 text-caption">
            From <Link href={`/accounts/${appeal.accountId}`} className="text-navy-700 hover:text-brand-700">{appeal.accountName}</Link> · filed {formatDate(appeal.filedAt)}
          </p>
        </div>
        {!detailed && (
          <Link href={`/queues/appeals/${appeal.id}`} className="text-sm font-medium text-navy-700 hover:text-brand-700">
            Open appeal
          </Link>
        )}
      </div>
      <div className="space-y-4 px-5 py-4">
        {appeal.purchaseBlock ? (
          <div>
            <p className="mb-2 text-label">Store reversals that caused the block</p>
            <ul className="divide-y divide-line rounded-xl border border-line text-sm">
              {appeal.purchaseBlock.reversals.map((r, i) => (
                <li key={i} className="flex justify-between gap-3 px-3 py-2">
                  <span>{r.product}</span>
                  <span className="text-muted">
                    {r.store} · {formatDate(r.date)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div>
            <p className="mb-2 text-label">Content as it looked when actioned</p>
            <div className="rounded-xl bg-canvas p-4">
              <KeyValues rows={appeal.snapshot} />
            </div>
          </div>
        )}
        <div>
          <p className="mb-2 text-label">Appeal text ({appeal.appealText.length}/1,000)</p>
          <blockquote className="rounded-xl border-l-4 border-brand-500 bg-brand-50/50 px-4 py-3 text-sm leading-6 whitespace-pre-wrap">{appeal.appealText}</blockquote>
        </div>
        {appeal.soloOperatorCase ? (
          <Notice tone="info" title="Original reason hidden">
            You are deciding an appeal against your own decision as the only moderator. Look at the content fresh and write a one-line reason (Rulebook 3.10.3).
          </Notice>
        ) : (
          <KeyValues
            rows={[
              { label: "Original decision", value: `${appeal.originalAction === "remove" ? "Removed" : appeal.originalAction} by ${appeal.originalAdminName}` },
              { label: "Original reason", value: appeal.originalReason },
            ]}
          />
        )}
      </div>
      <div className="border-t border-line px-5 py-3.5">
        <DecisionActions
          queue="appeals"
          itemId={appeal.id}
          itemLabel={appeal.title}
          actions={actions}
          noteRequired={appeal.soloOperatorCase}
          noteLabel={appeal.soloOperatorCase ? "One-line written reason" : undefined}
          onDecided={onDecided}
        />
        <p className="mt-2 text-caption">The second decision is final (Rulebook 3.10.4).</p>
      </div>
    </Card>
  );
}
