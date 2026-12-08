"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { KeyValues } from "@/components/admin/key-values";
import { Badge, Button, Card, CardBody, CardHeader, DataTable, Notice, Radio, type Column } from "@/components/ui";
import { AffiliateActionDialog } from "@/features/affiliates/components/action-dialog";
import { useAffiliate, useAffiliateAudit, useAffiliatePayouts, useAffiliateAction } from "@/features/affiliates/hooks/use-affiliates";
import { pkr } from "@/features/affiliates/format";
import { affiliatesService, hasOpenAppeal } from "@/services/affiliates.service";
import { AFFILIATE_NOTICES, AFFILIATE_REASONS, STOP_KINDS } from "@/constants/affiliates";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Affiliate, AffiliateAction, Payout, Referral, StopKind } from "@/types/affiliate";

type Dialog =
  | { kind: "stop" }
  | { kind: "close" }
  | { kind: "restart" }
  | { kind: "approve" }
  | { kind: "reveal" }
  | { kind: "fake" | "clear"; referral: Referral }
  | { kind: "hold"; payout: Payout };

const APPEAL_DAYS_FALLBACK = 30;

/** Short admin-side words for a referral's state, with the AF 8.7 reason when it is Not paid. */
function referralLabel(r: Referral): string {
  if (r.state === "Not paid") return `Not paid · ${r.notPaidReason}`;
  if (r.state === "Earned · waiting") return `Earned · ${r.store} · payable after ${formatDate(r.payableAfter)}`;
  return r.state;
}

function StopDialog({ a, onClose }: { a: Affiliate; onClose: () => void }) {
  const [kind, setKind] = useState<StopKind>("Policy breach");
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.changeState(a.id, { kind: "stop", stopKind: kind } as AffiliateAction, v.reason, v.note).then((r) => { affiliatesService.markReportActed(a.id); return r; }), "Affiliate stopped", onClose);
  return (
    <AffiliateActionDialog
      title={`Stop ${a.code}`}
      effect="The link stops working and unpaid money is held, not lost, while the affiliate can appeal."
      notice={AFFILIATE_NOTICES.stop}
      reasons={AFFILIATE_REASONS.stop}
      confirmLabel="Stop affiliate"
      tone="danger"
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Kind of stop (required)</legend>
        {STOP_KINDS.map((k) => (
          <div key={k.value} className="rounded-xl border border-line p-3">
            <Radio name="stop-kind" label={k.label} checked={kind === k.value} onChange={() => setKind(k.value)} />
            <p className="mt-1 pl-7 text-caption">{k.help}</p>
          </div>
        ))}
      </fieldset>
    </AffiliateActionDialog>
  );
}

function StateDialog({ a, kind, onClose }: { a: Affiliate; kind: "close" | "restart" | "approve"; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.changeState(a.id, { kind }, v.reason, v.note), kind === "close" ? "Affiliate closed" : kind === "approve" ? "Affiliate approved" : "Affiliate restarted", onClose);
  return (
    <AffiliateActionDialog
      title={`${kind === "close" ? "Close" : kind === "approve" ? "Approve" : "Restart"} ${a.code}`}
      effect={
        kind === "approve"
          ? "The affiliate becomes Active and their link starts to count."
          : kind === "close"
            ? "Treated exactly as Leave: ready money goes out in the next payout whatever the amount, waiting money becomes Not paid (Left the programme), the link is dead and there is no appeal. The person may join again."
          : a.state === "Removed"
            ? "Back to Active with a new link and zero strikes. Money that was cancelled stays cancelled; nobody can create a commission by hand."
            : "Back to Active on the same link with zero strikes. Waiting money is paid again from the next payout and a payout row held for the Stop goes back to Listed."
      }
      notice={kind === "close" ? AFFILIATE_NOTICES.close : AFFILIATE_NOTICES.restart}
      reasons={AFFILIATE_REASONS[kind === "approve" ? "restart" : kind]}
      confirmLabel={kind === "close" ? "Close record" : kind === "approve" ? "Approve affiliate" : "Restart affiliate"}
      tone={kind === "close" ? "danger" : "default"}
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    />
  );
}

function RevealDialog({ a, onClose, onShown }: { a: Affiliate; onClose: () => void; onShown: (v: { cnic: string; iban: string }) => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.revealBank(a.id, v.reason).then(onShown), "Shown once, and logged", onClose);
  return (
    <AffiliateActionDialog
      title={`Show the full CNIC and IBAN of ${a.code}`}
      effect="Each view is written to the audit log with your reason. The numbers disappear when you leave this page."
      reasons={AFFILIATE_REASONS.reveal}
      confirmLabel="Show numbers"
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    />
  );
}

function ReferralDialog({ a, referral, kind, onClose }: { a: Affiliate; referral: Referral; kind: "fake" | "clear"; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.referralMark(a.id, referral.id, kind, v.reason, v.note), kind === "fake" ? "Marked not genuine" : "Mark cleared", onClose);
  return (
    <AffiliateActionDialog
      title={kind === "fake" ? "Mark this referral fake" : "Clear the fake mark"}
      effect={
        kind === "fake"
          ? "The referral becomes Not paid (Business not genuine). The referred business itself is not touched; a fake listing goes through normal moderation."
          : "The referral goes back to the state it had before the mark. The hold days do not start again."
      }
      notice={kind === "fake" ? AFFILIATE_NOTICES.markFake : AFFILIATE_NOTICES.clearMark}
      reasons={kind === "fake" ? AFFILIATE_REASONS.markFake : AFFILIATE_REASONS.clearMark}
      confirmLabel={kind === "fake" ? "Mark fake" : "Clear mark"}
      tone={kind === "fake" ? "danger" : "default"}
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    />
  );
}

function HoldDialog({ payout, onClose }: { payout: Payout; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.payoutHold(payout.id, "hold", v.reason, v.note), "Payout held", onClose);
  return (
    <AffiliateActionDialog
      title={`Hold the ${payout.month} payout`}
      effect="The whole row waits for the hold days in AFFILIATE_PAYOUT_HOLD_DAYS or until an admin releases it. Choose Bank rejected only after a bounced transfer."
      notice={AFFILIATE_NOTICES.holdPayout}
      reasons={AFFILIATE_REASONS.holdPayout}
      confirmLabel="Hold payout"
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    />
  );
}

export default function AffiliateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useAffiliate(id);
  const payouts = useAffiliatePayouts(id);
  const audit = useAffiliateAudit(id);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [bank, setBank] = useState<{ cnic: string; iban: string } | null>(null);
  const close = () => setDialog(null);

  const referralColumns: Column<Referral>[] = [
    { key: "signed", header: "Signed up", cell: (r) => formatDate(r.signedUpAt), sortValue: (r) => r.signedUpAt, primary: true },
    { key: "state", header: "State", cell: (r) => referralLabel(r) },
    // AF10: the label follows the price paid, never the location.
    { key: "tier", header: "Paid", cell: (r) => (r.priceTier ? `${r.priceTier} · ${pkr(r.amount)}` : "—") },
    { key: "acct", header: "Referred account", cell: (r) => <Link href={`/accounts/${r.referredAccountId}`} className="text-navy-700 hover:text-brand-700">{r.referredAccountName}</Link>, hideable: true },
    { key: "marks", header: "Marks", cell: (r) => (r.marks.length ? <div className="flex flex-wrap gap-1">{r.marks.map((m) => <Badge key={m} tone="warning">{m}</Badge>)}</div> : "—") },
  ];
  const payoutColumns: Column<Payout>[] = [
    { key: "month", header: "Month", cell: (p) => p.month, primary: true },
    { key: "gross", header: "Gross", cell: (p) => pkr(p.gross) },
    { key: "tax", header: "Tax", cell: (p) => pkr(p.tax) },
    { key: "net", header: "Net", cell: (p) => pkr(p.net) },
    { key: "state", header: "State", cell: (p) => (<span>{p.state}{p.holdReason ? ` · ${p.holdReason}` : ""}</span>) },
  ];

  return (
    <RequirePermission permission="VIEW_AFFILIATES">
      <QueryBoundary query={query}>
        {(a) => (
          <>
            <PageHeader
              back={{ href: "/affiliates", label: "Affiliates" }}
              title={<span className="flex flex-wrap items-center gap-3"><span className="font-mono">{a.code}</span> <StateBadge state={a.state} />{a.stopKind && <Badge tone="warning">{a.stopKind}</Badge>}</span>}
              description={<>{a.accountName} · joined {formatDate(a.joinedAt)}</>}
              actions={
                <Can permission="MANAGE_AFFILIATE_STATE">
                  {a.state === "Pending" && <Button variant="navy" onClick={() => setDialog({ kind: "approve" })}>Approve</Button>}
                  {a.state === "Active" && (<><Button variant="danger" onClick={() => setDialog({ kind: "stop" })}>Stop</Button><Button variant="outline" onClick={() => setDialog({ kind: "close" })}>Close</Button></>)}
                  {(a.state === "Stopped" || a.state === "Removed") && <Button variant="navy" onClick={() => setDialog({ kind: "restart" })}>Restart</Button>}
                </Can>
              }
            />
            {a.state === "Stopped" && (
              <Notice tone="warning" className="mb-5" title={`Stopped (${a.stopKind})`}>
                {hasOpenAppeal(a.id) ? <>An appeal is open in the <Link className="font-medium underline" href="/queues/appeals">Appeals queue</Link> (filter Affiliate). </> : <>The affiliate can appeal until {formatDate(new Date(new Date(a.stoppedAt ?? Date.now()).getTime() + APPEAL_DAYS_FALLBACK * 86_400_000).toISOString())} (AFFILIATE_APPEAL_DAYS). </>}
                {a.stopKind === "Joining condition" ? "If removed, money already Ready to pay is still sent." : "If removed, all unpaid money is cancelled."}
              </Notice>
            )}
            {a.state === "Removed" && <Notice tone="info" className="mb-5">Removed. The phone, CNIC and IBAN cannot be used to join again. Only an admin Restart brings the person back; cancelled money stays cancelled.</Notice>}
            {a.state === "Active" && a.referrals.every((r) => !["Signed up", "Earned · waiting", "Ready to pay"].includes(r.state)) && (
              <Notice tone="info" className="mb-5">Nothing is owed and no referral is open. The daily job closes this record as Left when the link has gone unused for AFFILIATE_INACTIVE_DAYS.</Notice>
            )}
            {a.bankChangedAt && <Notice tone="warning" className="mb-5">Bank details changed {formatDateTime(a.bankChangedAt)}. The payout pauses for AFFILIATE_BANK_CHANGE_HOLD_DAYS.</Notice>}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Details" description="Phone and CNIC cannot be changed by anyone. No admin edits the IBAN or the holder name." />
                <CardBody className="space-y-4">
                  <KeyValues
                    rows={[
                      { label: "Account", value: <Link href={`/accounts/${a.accountId}`} className="text-navy-700 hover:text-brand-700">{a.accountName}</Link> },
                      { label: "Phone (WhatsApp)", value: a.phoneMasked },
                      { label: "CNIC", value: bank?.cnic ?? a.cnicMasked },
                      { label: "IBAN", value: bank?.iban ?? a.ibanMasked },
                      { label: "Account holder name", value: a.holderName },
                      { label: "Strikes, last 12 months", value: `${a.strikes.length}` },
                    ]}
                  />
                  <Can permission="VIEW_AFFILIATE_FULL_BANK">
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "reveal" })}><Eye className="h-4 w-4" aria-hidden /> Show full CNIC and IBAN (logged)</Button>
                  </Can>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Strikes" description="Counted only after money was marked Paid; nothing is taken back (AF 8.4)." />
                <CardBody>
                  {a.strikes.length === 0 ? <p className="text-sm text-muted">No strikes.</p> : (
                    <ul className="divide-y divide-line text-sm">{a.strikes.map((s) => <li key={s.id} className="flex justify-between gap-3 py-2"><span>{s.kind}</span><span className="text-muted">{formatDate(s.at)}</span></li>)}</ul>
                  )}
                </CardBody>
              </Card>
            </div>

            <div className="mt-6 space-y-6">
              <DataTable
                columns={referralColumns}
                rows={a.referrals}
                rowKey={(r) => r.id}
                caption="Referrals"
                empty={{ title: "No referrals yet" }}
                toolbar={<h2 className="text-card-title">Referrals</h2>}
                rowActions={(r) => (
                  <Can permission="MARK_REFERRAL_FAKE">
                    {(r.state === "Earned · waiting" || r.state === "Ready to pay") && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "fake", referral: r })}>Mark fake</Button>}
                    {r.state === "Not paid" && r.notPaidReason === "Business not genuine" && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "clear", referral: r })}>Clear</Button>}
                  </Can>
                )}
              />
              <DataTable
                columns={payoutColumns}
                rows={payouts.data}
                rowKey={(p) => p.id}
                loading={payouts.isPending}
                caption="Payouts"
                empty={{ title: "No payouts yet" }}
                toolbar={<h2 className="text-card-title">Payouts</h2>}
                rowActions={(p) => (
                  <Can permission="HOLD_AFFILIATE_PAYOUT">
                    {p.state === "Listed" && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "hold", payout: p })}>Hold payout</Button>}
                  </Can>
                )}
              />
              <Card>
                <CardHeader title="History" description="The rows the affiliate sees in their own History (AF 10.2), with the admin's name in place of “NAAMPATA team”." />
                <ul className="divide-y divide-line px-5 text-sm">
                  {a.history.map((h) => (<li key={h.id} className="flex justify-between gap-3 py-2.5"><span>{h.text}{h.adminName && <span className="text-muted"> · {h.adminName}</span>}</span><span className="text-caption">{formatDateTime(h.at)}</span></li>))}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Audit log for this affiliate" />
                <ul className="divide-y divide-line px-5 text-sm">
                  {audit.data?.length ? audit.data.map((r) => (<li key={r.id} className="py-2.5"><p>{r.action} <span className="text-muted">· {r.adminName} ({r.roleUsed})</span></p><p className="text-caption">{formatDateTime(r.at)}{r.reason ? ` · ${r.reason}` : ""}{r.note ? ` · ${r.note}` : ""}</p></li>)) : <li className="py-4 text-muted">No admin action yet.</li>}
                </ul>
              </Card>
            </div>

            {dialog?.kind === "stop" && <StopDialog a={a} onClose={close} />}
            {(dialog?.kind === "close" || dialog?.kind === "restart" || dialog?.kind === "approve") && <StateDialog a={a} kind={dialog.kind} onClose={close} />}
            {dialog?.kind === "reveal" && <RevealDialog a={a} onClose={close} onShown={setBank} />}
            {(dialog?.kind === "fake" || dialog?.kind === "clear") && <ReferralDialog a={a} referral={dialog.referral} kind={dialog.kind} onClose={close} />}
            {dialog?.kind === "hold" && <HoldDialog payout={dialog.payout} onClose={close} />}
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
