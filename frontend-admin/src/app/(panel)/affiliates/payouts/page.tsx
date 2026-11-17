"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Button, DataTable, Field, Input, Modal, Notice, Select, Tooltip, type Column } from "@/components/ui";
import { AffiliateActionDialog } from "@/features/affiliates/components/action-dialog";
import { useAffiliateAction, usePayout, usePayoutList, useTaxSet } from "@/features/affiliates/hooks/use-affiliates";
import { pkr } from "@/features/affiliates/format";
import { affiliatesService } from "@/services/affiliates.service";
import { AFFILIATE_NOTICES, AFFILIATE_REASONS, BANK_REFERENCE_EDIT_HOURS, PAYOUT_NOT_SET_MESSAGE } from "@/constants/affiliates";
import { downloadCsv, formatDate } from "@/lib/format";
import type { Payout, PayoutDetail, Referral } from "@/types/affiliate";

type Dialog =
  | { kind: "hold" | "release" | "paid" | "reference"; payout: Payout }
  | { kind: "csv" }
  | { kind: "marked"; payout: PayoutDetail; referral: Referral; action: "pay" | "hold30" | "fake" };

function monthOptions(): { value: string; label: string }[] {
  const now = new Date();
  return [0, -1, -2].map((o) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + o, 1));
    return { value: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) };
  });
}

const stateTone = { Listed: "info", Held: "warning", Paid: "success", Cancelled: "neutral" } as const;

function MarkedDialog({ d, onClose }: { d: Extract<Dialog, { kind: "marked" }>; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.markedReferral(d.payout.id, d.referral.id, d.action, v.reason, v.note), "Done", onClose);
  const copy = { pay: "Pay clears the mark; the money is paid as normal.", hold30: "Hold for 30 days: the referral leaves this row and returns to Ready by itself after AFFILIATE_PAYOUT_HOLD_DAYS.", fake: "Mark fake: the referral becomes Not paid (Business not genuine) and the affiliate may appeal." };
  return (
    <AffiliateActionDialog
      title={{ pay: "Pay", hold30: "Hold for 30 days", fake: "Mark fake" }[d.action]}
      effect={copy[d.action]}
      notice={d.action === "fake" ? AFFILIATE_NOTICES.markFake : undefined}
      reasons={AFFILIATE_REASONS[d.action === "pay" ? "pay" : d.action === "hold30" ? "hold30" : "markFake"]}
      confirmLabel={{ pay: "Pay", hold30: "Hold for 30 days", fake: "Mark fake" }[d.action]}
      tone={d.action === "fake" ? "danger" : "default"}
      pending={m.isPending}
      onClose={onClose}
      onConfirm={(v) => m.mutate(v)}
    />
  );
}

function PayoutDialog({ d, onClose }: { d: Extract<Dialog, { kind: "hold" | "release" | "paid" | "reference" }>; onClose: () => void }) {
  const [reference, setReference] = useState(d.payout.bankReference ?? "");
  const hold = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.payoutHold(d.payout.id, d.kind === "release" ? "release" : "hold", v.reason, v.note), d.kind === "release" ? "Row released" : "Row held", onClose);
  const paid = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.markPaid(d.payout.id, reference, v.reason, v.note), "Marked Paid", onClose);
  const edit = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.editReference(d.payout.id, reference, v.reason), "Reference corrected", onClose);
  const title = `${d.payout.code} · ${d.payout.month}`;
  if (d.kind === "hold")
    return <AffiliateActionDialog title={`Hold ${title}`} effect="Holds the whole row. Pick Bank rejected when a transfer bounced; that hold ends only after the affiliate changes the IBAN or name and the bank-change hold passes." notice={AFFILIATE_NOTICES.holdPayout} reasons={AFFILIATE_REASONS.holdPayout} confirmLabel="Hold row" pending={hold.isPending} onClose={onClose} onConfirm={(v) => hold.mutate(v)} />;
  if (d.kind === "release")
    return <AffiliateActionDialog title={`Release ${title}`} effect="The same row goes back to Listed at once. For a bounced transfer, use this only when the affiliate confirms the details are right and the bank failed; the bank-change hold then does not apply." reasons={AFFILIATE_REASONS.release} confirmLabel="Release row" pending={hold.isPending} onClose={onClose} onConfirm={(v) => hold.mutate(v)} />;
  const referenceField = (
    <Field label="Bank reference number" htmlFor="bank-ref" required hint={d.kind === "reference" ? `Can be corrected for ${BANK_REFERENCE_EDIT_HOURS} hours only; after that, correct it with a note in the audit log.` : undefined}>
      <Input id="bank-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
    </Field>
  );
  if (d.kind === "reference")
    return <AffiliateActionDialog title={`Correct the reference for ${title}`} effect="Super Admin only; logged with the old and new value." reasons={AFFILIATE_REASONS.editReference} confirmLabel="Save reference" pending={edit.isPending} confirmDisabled={!reference.trim()} onClose={onClose} onConfirm={(v) => edit.mutate(v)}>{referenceField}</AffiliateActionDialog>;
  return (
    <AffiliateActionDialog title={`Mark ${title} Paid`} effect={`Only after you sent the bank transfer for ${pkr(d.payout.gross)} gross. Tax is worked out at the current AFFILIATE_TAX_PERCENT. The row and the referrals inside it become Paid and cannot change after this.`} notice={AFFILIATE_NOTICES.markPaid} reasons={AFFILIATE_REASONS.markPaid} confirmLabel="Mark Paid" pending={paid.isPending} confirmDisabled={!reference.trim()} onClose={onClose} onConfirm={(v) => paid.mutate(v)}>
      {referenceField}
    </AffiliateActionDialog>
  );
}

function CsvDialog({ month, onClose }: { month: string; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.csv(month, v.reason).then((r) => downloadCsv(r.filename, r.csv)), "CSV downloaded", onClose);
  return (
    <AffiliateActionDialog title="Download the payout CSV" effect="Holds affiliate codes, account holder names, full IBANs and net amounts for Listed rows. It is the only download with a person's name and bank details; every download is logged." reasons={AFFILIATE_REASONS.csv} confirmLabel="Download" pending={m.isPending} onClose={onClose} onConfirm={(v) => m.mutate(v)} />
  );
}

function RowPanel({ id, onClose, onAction }: { id: string; onClose: () => void; onAction: (d: Dialog) => void }) {
  const q = usePayout(id);
  const p = q.data;
  return (
    <Modal open onClose={onClose} size="lg" title={p ? `${p.code} · ${p.month}` : "Payout"} description={p ? `${p.holderName} · ${p.ibanMasked}` : undefined}>
      <QueryBoundary query={q}>
        {(row) => (
          <ul className="divide-y divide-line text-sm">
            {row.referrals.length === 0 && <li className="py-3 text-muted">No referrals left in this row.</li>}
            {row.referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p>{r.priceTier} · {pkr(r.amount)} · {r.store}</p>
                  <div className="mt-1 flex flex-wrap gap-1">{r.marks.map((m) => <Badge key={m} tone="warning">{m}</Badge>)}</div>
                </div>
                {r.marks.length > 0 && row.state !== "Paid" && (
                  <Can anyOf={["HOLD_AFFILIATE_PAYOUT", "MARK_REFERRAL_FAKE"]}>
                    <div className="flex gap-1.5">
                      <Can permission="HOLD_AFFILIATE_PAYOUT">
                        <Button size="sm" variant="outline" onClick={() => onAction({ kind: "marked", payout: row, referral: r, action: "pay" })}>Pay</Button>
                        <Button size="sm" variant="outline" onClick={() => onAction({ kind: "marked", payout: row, referral: r, action: "hold30" })}>Hold for 30 days</Button>
                      </Can>
                      <Can permission="MARK_REFERRAL_FAKE"><Button size="sm" variant="outline" className="border-red-200 text-red-700" onClick={() => onAction({ kind: "marked", payout: row, referral: r, action: "fake" })}>Mark fake</Button></Can>
                    </div>
                  </Can>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Modal>
  );
}

/** AF 11.3 screen 3: the monthly money screen. Not a queue. Marked rows and big first payouts sit at the top. */
export default function PayoutsPage() {
  const months = monthOptions();
  const [month, setMonth] = useState(months[0].value);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const query = usePayoutList(month);
  const tax = useTaxSet();
  const taxMissing = tax.data === false;
  const rows = query.data;
  const marked = rows?.filter((p) => (p.marked ?? 0) > 0 || (p.firstPayout && p.gross >= 25000)).length ?? 0;

  const columns: Column<Payout>[] = [
    { key: "code", header: "Affiliate code", primary: true, cell: (p) => (<div><p className="font-mono text-[13px] font-medium">{p.code}</p>{p.firstPayout && <Badge tone="warning">First payout</Badge>} {(p.marked ?? 0) > 0 && <Badge tone="warning">{p.marked} marked</Badge>}</div>) },
    { key: "gross", header: "Gross", cell: (p) => <span className="tabular-nums">{pkr(p.gross)}</span> },
    { key: "tax", header: "Tax", cell: (p) => <span className="tabular-nums">{pkr(p.tax)}</span> },
    { key: "net", header: "Net", cell: (p) => <span className="tabular-nums">{pkr(p.net)}</span> },
    { key: "state", header: "State", cell: (p) => (<div><Badge tone={stateTone[p.state]} dot>{p.state}</Badge>{p.holdReason && <p className="mt-0.5 text-caption">{p.holdReason}{p.heldUntil ? ` · until ${formatDate(p.heldUntil)}` : ""}</p>}{p.paidAt && <p className="mt-0.5 text-caption">Ref. {p.bankReference} · {formatDate(p.paidAt)}</p>}</div>) },
  ];

  return (
    <RequirePermission permission="VIEW_AFFILIATES">
      <PageHeader
        title="Affiliate payouts"
        description="One row per affiliate per month, built automatically on the 20th. Sending the bank transfers is a person's job; nothing here pays by itself."
        actions={<Can permission="DOWNLOAD_AFFILIATE_CSV"><Button variant="outline" onClick={() => setDialog({ kind: "csv" })}><Download className="h-4 w-4" aria-hidden /> Download CSV</Button></Can>}
      />
      {taxMissing && <Notice tone="warning" className="mb-4" title="Tax rate not set">{PAYOUT_NOT_SET_MESSAGE}. Rows stay Listed and Mark Paid is disabled until a Super Admin sets AFFILIATE_TAX_PERCENT in Settings → Affiliates.</Notice>}
      {marked > 0 && <Notice tone="info" className="mb-4">{marked} row(s) carry marks or a first payout, shown at the top. A mark is a signal, never proof; if nobody acts, the money is paid as normal.</Notice>}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(p) => p.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(p) => setOpen(p.id)}
        caption="Affiliate payouts"
        empty={{ title: "No payout rows", description: "Nothing was built for this month, or every total was under the minimum." }}
        toolbar={<Select aria-label="Month" className="w-52" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select>}
        rowActions={(p) => (
          <div className="flex flex-wrap justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Can permission="HOLD_AFFILIATE_PAYOUT">
              {p.state === "Listed" && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "hold", payout: p })}>Hold</Button>}
              {p.state === "Held" && (p.holdReason === "Admin hold" || p.holdReason === "Bank rejected") && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "release", payout: p })}>Release</Button>}
            </Can>
            <Can permission="MARK_PAYOUT_PAID">
              {p.state === "Listed" && (taxMissing ? <Tooltip content={PAYOUT_NOT_SET_MESSAGE}><span tabIndex={0}><Button size="sm" variant="navy" disabled>Mark Paid</Button></span></Tooltip> : <Button size="sm" variant="navy" onClick={() => setDialog({ kind: "paid", payout: p })}>Mark Paid</Button>)}
              {p.state === "Paid" && p.paidAt && Date.now() - new Date(p.paidAt).getTime() < BANK_REFERENCE_EDIT_HOURS * 3_600_000 && <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "reference", payout: p })}>Edit reference</Button>}
            </Can>
          </div>
        )}
      />
      {open && <RowPanel id={open} onClose={() => setOpen(null)} onAction={(d) => { setOpen(null); setDialog(d); }} />}
      {dialog?.kind === "csv" && <CsvDialog month={month} onClose={() => setDialog(null)} />}
      {dialog?.kind === "marked" && <MarkedDialog d={dialog} onClose={() => setDialog(null)} />}
      {dialog && dialog.kind !== "csv" && dialog.kind !== "marked" && <PayoutDialog d={dialog} onClose={() => setDialog(null)} />}
    </RequirePermission>
  );
}
