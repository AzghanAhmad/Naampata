"use client";

import Link from "next/link";
import { DecisionSource } from "@/components/admin/decision-source";
import { Clock, Copyright, ExternalLink, ImageIcon, PauseCircle } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { ReportsTable } from "@/components/admin/reports-table";
import { FEATURE_LABELS, COUNTRY_NAME } from "@/constants/geo";
import { formatDateTime, formatNumber, timeAgo } from "@/lib/format";
import type { ReviewQueueItem } from "@/types/moderation";
import { ClaimButton } from "./claim-button";
import { DecisionActions, type ActionSpec } from "./decision-actions";

/** AP 4.4: a card shows only the actions that fit its state. */
function actionsFor(item: ReviewQueueItem): ActionSpec[] {
  // A post waiting for approval: approve it or send it back with a reason.
  if (item.post) return [{ action: "approve_post" }, { action: "decline_post" }];
  // A report from the API: a removed item can be cleared or restored; a live one removed, recorded or escalated.
  if (item.report) {
    if (item.visibility === "removed") return [{ action: "clear" }, { action: "restore" }];
    return [{ action: "clear" }, { action: "remove" }, { action: "record_violation" }, { action: "escalate_csam" }];
  }
  if (item.copyright) return [{ action: "clear" }, { action: "remove" }];
  if (item.lowPriority) return [{ action: "clear" }, { action: "record_violation" }];
  if (item.feature === "review") return [{ action: "clear" }, { action: "remove" }, { action: "remove_reply" }];
  if (item.feature === "chat") return [{ action: "clear" }, { action: "record_violation" }, { action: "escalate_csam" }];
  const list: ActionSpec[] = [{ action: "clear" }, { action: "remove" }];
  if (item.visibility === "emergency_hidden") list.push({ action: "restore" });
  list.push({ action: "escalate_csam" });
  return list;
}

function cardRows(item: ReviewQueueItem) {
  const c = item.card;
  if (!c) return [];
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (c.business) rows.push({ label: "Business", value: <Link href={c.business.href} className="font-medium text-navy-700 hover:text-brand-700">{c.business.name}</Link> });
  if (c.thumbnailAlt) rows.push({ label: "Thumbnail", value: c.thumbnailAlt });
  if (c.reach) rows.push({ label: "Reach", value: c.reach });
  if (c.daysLeft !== undefined) rows.push({ label: "Days left", value: String(c.daysLeft) });
  if (c.safetyGate) rows.push({ label: "Safety Gate result", value: c.safetyGate });
  if (c.legalConfirmedAt) rows.push({ label: "Legal confirmation", value: formatDateTime(c.legalConfirmedAt) });
  return rows;
}

/** CH 11.1: read-only; admins never edit, delete or add a message (CH 11.4). */
function ChatContext({ ctx }: { ctx: NonNullable<ReviewQueueItem["chatContext"]> }) {
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <p className="text-label">Last {ctx.messages.length} messages</p>
      <ol className="max-h-48 space-y-1.5 overflow-auto text-sm">
        {ctx.messages.map((m, i) => <li key={i}><span className="text-caption">{m.from} · {formatDateTime(m.at)}</span><br />{m.text}</li>)}
      </ol>
      <ul className="grid gap-1 text-xs text-muted sm:grid-cols-2">
        {ctx.parties.map((p) => <li key={p.name}>{p.name}: account {formatNumber(p.accountAgeDays)} days, trust {p.trustScore}, {p.plan}, {p.priorReports} prior reports</li>)}
      </ul>
      <p className="text-caption">Reporter has filed {ctx.reporterReportCount} reports before.</p>
    </div>
  );
}

/** RV 11.1: all versions, the reported one marked; fraud signals are watch-list flags (Rule 3.2.2 point 10). */
function ReviewContext({ ctx }: { ctx: NonNullable<ReviewQueueItem["reviewContext"]> }) {
  return (
    <div className="space-y-2 rounded-xl border border-line p-3 text-sm">
      <p className="text-label">About {ctx.listingOrItem}</p>
      <ul className="space-y-1.5">
        {ctx.versions.map((v) => <li key={v.version}><strong>Version {v.version}</strong> · {v.rating} of 5 · {formatDateTime(v.at)}{v.reported && <Badge tone="warning">Reported</Badge>}<br />{v.text}</li>)}
      </ul>
      {ctx.photos.length > 0 && <p className="text-caption">Photos: {ctx.photos.join(", ")}</p>}
      <p className="text-caption">Reporter has filed {ctx.reporterReportCount} reports before.</p>
      <p className="flex flex-wrap items-center gap-1.5">Fraud signals fired: {ctx.fraudSignals.length === 0 ? "none" : ctx.fraudSignals.map((s) => <Badge key={s} tone="danger">{s}</Badge>)}</p>
    </div>
  );
}

export function ReviewCard({ item }: { item: ReviewQueueItem }) {
  return (
    <Card as="article" className={item.copyright ? "border-brand-100 ring-1 ring-brand-100" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {item.copyright && (
              <Badge tone="brand">
                <Copyright className="h-3 w-3" aria-hidden /> Copyright complaint
              </Badge>
            )}
            <Badge tone="navy">{FEATURE_LABELS[item.feature]}</Badge>
            {item.post && <Badge tone="info" dot>{item.post.kindLabel} · {item.post.heldReason ? "held by automatic check" : "pending approval"}</Badge>}
            {!item.post && item.threshold && <Badge tone={item.threshold === "B" ? "danger" : "warning"}>Threshold {item.threshold}{item.openReports ? ` · ${item.openReports} open reports` : ""}</Badge>}
            {item.visibility === "emergency_hidden" && <Badge tone="danger" dot>Emergency-hidden</Badge>}
            {(item.visibility === "emergency_hidden" || item.visibility === "rule_hidden") && <DecisionSource automatic />}
            {item.visibility === "removed" && <Badge tone="neutral" dot>Item removed</Badge>}
            {item.lowPriority && <Badge tone="neutral">Low priority: poster already closed it</Badge>}
            {item.visibility === "rule_hidden" && <Badge tone="warning" dot>Rule-hidden</Badge>}
          </div>
          <h2 className="text-card-title">{item.title}</h2>
          <p className="mt-0.5 text-caption">
            {item.countryCode ? `${item.city}, ${COUNTRY_NAME[item.countryCode] ?? item.countryCode} · ` : ""}in queue {timeAgo(item.enteredAt)}
          </p>
        </div>
        <Link href={item.targetHref} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:text-brand-700">
          Open detail <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <div className="grid gap-5 px-5 py-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {item.reportedPhoto && (
            <figure className="overflow-hidden rounded-xl border border-line">
              <div className={`flex h-40 items-center justify-center ${item.reportedPhoto.tone}`}>
                <ImageIcon className="h-10 w-10 text-navy-900/40" aria-hidden />
              </div>
              <figcaption className="px-3 py-2 text-caption">Reported photo (shown first): {item.reportedPhoto.alt}</figcaption>
            </figure>
          )}
          {item.copyright && (
            <div className="rounded-xl bg-brand-50/60 p-4">
              <p className="mb-2 text-label">Complaint from the /copyright form</p>
              <KeyValues
                rows={[
                  { label: "Name", value: item.copyright.name },
                  { label: "Email", value: item.copyright.email },
                  { label: "Link", value: item.copyright.link },
                  { label: "What was copied and why", value: item.copyright.whatCopiedAndWhy },
                  { label: "Good-faith statement", value: `Ticked · ${formatDateTime(item.copyright.goodFaithTickedAt)}` },
                  ...(item.copyright.filedFromNotice ? [{ label: "Source", value: "Filed by a Super Admin for a notice sent by email or post; no email code was sent" }] : []),
                ]}
              />
            </div>
          )}
          <KeyValues rows={[...cardRows(item), ...item.fields]} />
          {item.chatContext && <ChatContext ctx={item.chatContext} />}
          {item.reviewContext && <ReviewContext ctx={item.reviewContext} />}
          {item.reports.length > 0 && (
            <div>
              <p className="mb-2 text-label">Reports ({item.reports.length})</p>
              <ReportsTable reports={item.reports} />
            </div>
          )}
        </div>
        <aside className="space-y-3 rounded-xl bg-canvas p-4 text-sm">
          {item.post ? (
            <>
              <p className="text-label">Post</p>
              <KeyValues
                columns={1}
                rows={[
                  { label: "Business", value: item.post.businessName },
                  { label: "Owner", value: item.post.ownerName },
                  { label: "Status", value: item.post.heldReason ? `Held by automatic check: ${item.post.heldReason}` : "Pending approval" },
                ]}
              />
              {item.accountId && (
                <Link href={`/accounts/${item.accountId}`} className="inline-block font-medium text-navy-700 hover:text-brand-700">
                  Open owner account
                </Link>
              )}
            </>
          ) : item.report ? (
            <>
              <p className="text-label">Report</p>
              <KeyValues
                columns={1}
                rows={[
                  { label: "Status", value: item.report.status.replace("_", " ").toLowerCase() },
                  { label: "Reported by", value: item.report.reporter ?? "—" },
                  { label: "Assigned to", value: item.report.assignedTo ?? "Unassigned" },
                  { label: "Account age", value: item.hasAccountFacts ? `${formatNumber(item.accountAgeDays)} days` : "—" },
                  { label: "Trust score", value: item.hasAccountFacts ? String(item.trustScore) : "—" },
                  { label: "Prior violations", value: item.hasAccountFacts ? String(item.priorViolations) : "—" },
                  { label: "Reporter trust", value: item.reporterTrust === null || item.reporterTrust === undefined ? "— (guest)" : String(item.reporterTrust) },
                  { label: "Paid days paused since", value: item.paidDaysPausedSince ? formatDateTime(item.paidDaysPausedSince) : "—" },
                ]}
              />
              {item.accountId && (
                <Link href={`/accounts/${item.accountId}`} className="inline-block font-medium text-navy-700 hover:text-brand-700">
                  Open owner account
                </Link>
              )}
            </>
          ) : (
            <>
              <p className="text-label">Owner</p>
              <Link href={`/accounts/${item.accountId}`} className="font-medium text-navy-700 hover:text-brand-700">
                {item.accountName}
              </Link>
              <KeyValues
                columns={1}
                rows={[
                  { label: "Account age", value: `${item.accountAgeDays} days` },
                  { label: "Trust score", value: String(item.trustScore) },
                  { label: "Prior violations", value: String(item.priorViolations) },
                ]}
              />
            </>
          )}
          {item.paidDaysPausedSince && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Paid days paused since {formatDateTime(item.paidDaysPausedSince)}
            </p>
          )}
          <p className="flex items-center gap-1.5 text-caption">
            <Clock className="h-3.5 w-3.5" aria-hidden /> Entered {formatDateTime(item.enteredAt)}
          </p>
        </aside>
      </div>

      <div className="border-t border-line px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <DecisionActions queue="review" itemId={item.id} itemLabel={item.title} actions={actionsFor(item)} />
          {item.report?.status === "OPEN" && <ClaimButton kind="report" id={item.id} permission="report.resolve" />}
        </div>
      </div>
    </Card>
  );
}
