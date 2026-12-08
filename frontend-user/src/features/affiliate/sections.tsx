"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, CardBody, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadMore, Modal, Notice, Skeleton, toast, type BadgeTone } from "@/components/ui";
import { affiliateService } from "@/services/affiliate.service";
import { errorMessage } from "@/lib/api-client";
import { formatDate, formatPhone } from "@/lib/format";
import { AF, AF_MESSAGES, PRICE_TIER_LABEL, type AffiliateSettings } from "@/constants/affiliate";
import { bankSchema, formatCnic, type BankForm } from "./validation";
import type { AffiliateProfile, Payout, Referral, ReferralState } from "@/types/affiliate";

const pkr = (n: number) => `PKR ${n.toLocaleString("en-US")}`;

/* ------------------------------------ state messages (AF 5.1, AF 10) ------------------------------------ */

export function StateNotice({ p, s, onAppeal, appealing }: { p: AffiliateProfile; s: AffiliateSettings; onAppeal: () => void; appealing: boolean }) {
  if (p.state === "STOPPED") {
    return (
      <Notice
        tone="danger"
        title="Your link has stopped"
        action={p.stop && !p.stop.appealed ? <Button size="sm" onClick={onAppeal} loading={appealing}>Appeal</Button> : undefined}
      >
        {p.stop?.auto === false ? AF_MESSAGES.STOPPED_BREACH(s.appealDays) : AF_MESSAGES.STOPPED_STRIKES(s.strikeStopCount, s.appealDays)}
        {p.stop?.appealed ? " Your appeal is being looked at." : p.stop ? ` Appeal by ${formatDate(p.stop.appealUntil)}.` : ""}
      </Notice>
    );
  }
  if (p.state === "REMOVED") {
    const base = p.stop?.appealed ? AF_MESSAGES.REMOVED_LOST : AF_MESSAGES.REMOVED_NO_APPEAL(s.appealDays);
    return (
      <Notice tone="danger" title="You have been removed from the programme">
        {base} {p.stop?.kind === "JOINING_CONDITION" ? AF_MESSAGES.JOINING_CONDITION_SUFFIX : ""}
      </Notice>
    );
  }
  if (p.state === "LEFT") {
    const how = p.left?.how;
    return <Notice tone="info" title="You are not in the programme">{how === "ADMIN" ? AF_MESSAGES.CLOSED_ADMIN : how === "INACTIVE" ? AF_MESSAGES.CLOSED_INACTIVE : AF_MESSAGES.LEFT}</Notice>;
  }
  if (p.strikes > 0) {
    return <Notice tone="warning" title={`${p.strikes} strike${p.strikes > 1 ? "s" : ""}`}>{AF_MESSAGES.STRIKE_LIMIT(s.strikeStopCount)}</Notice>; // AF16
  }
  return null;
}

/* ------------------------------------------------- totals ------------------------------------------------- */

export function Totals({ p }: { p: AffiliateProfile }) {
  const items = [
    { label: "Signed up", value: String(p.totals.signedUp) },
    { label: "Waiting", value: pkr(p.totals.waiting) },
    { label: "Ready to pay", value: pkr(p.totals.ready) },
    { label: "Paid", value: pkr(p.totals.paid) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border border-line bg-surface p-4">
          <dt className="text-caption">{i.label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------------------------------------------- referrals (AF 5.3) ---------------------------------------------- */

const STATE_TONE: Record<ReferralState, BadgeTone> = { SIGNED_UP: "info", EXPIRED: "neutral", EARNED_WAITING: "warning", READY: "success", PAID: "navy", NOT_PAID: "danger" };

function stateWords(r: Referral): string {
  switch (r.state) {
    case "SIGNED_UP": return `Signed up · earns until ${r.date ? formatDate(r.date) : ""}`;
    case "EXPIRED": return "No purchase within 180 days"; // TODO(spec): AF 5.3 hard-codes 180; not read from AFFILIATE_EARN_DAYS.
    case "EARNED_WAITING": return `Earned · ${r.store === "APPLE" ? "Apple" : "Google"} · paid after ${r.date ? formatDate(r.date) : ""}`;
    case "READY": return "Ready to pay";
    case "PAID": return `Paid on ${r.date ? formatDate(r.date) : ""}`;
    case "NOT_PAID": return `Not paid · ${r.reason ?? ""}`;
  }
}

export function ReferralsTable({ s, canAppeal }: { s: AffiliateSettings; canAppeal: boolean }) {
  const q = useInfiniteQuery({
    queryKey: ["affiliate-referrals"],
    queryFn: ({ pageParam }) => affiliateService.referrals(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l) => l.nextCursor ?? undefined,
  });
  const appeal = useMutation({
    mutationFn: (id: string) => affiliateService.appeal({ kind: "REFERRAL", id }),
    onSuccess: () => toast.success("Appeal sent", "We will decide within 7 days."), // TODO(spec): 7 days comes from Rulebook 3.10.2, not an AFFILIATE_ setting.
    onError: (e) => toast.error("Could not send the appeal", errorMessage(e)),
  });
  const rows = q.data?.pages.flatMap((pg) => pg.items) ?? [];
  return (
    <section aria-labelledby="af-refs">
      <h2 id="af-refs" className="text-section-title mb-3">Referred businesses</h2>
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface"><EmptyState title="No sign-ups yet" description="When a business signs up through your link it appears here." /></div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="text-left text-caption"><tr><th className="px-4 py-2.5 font-medium">Signed up</th><th className="px-4 py-2.5 font-medium">Price paid</th><th className="px-4 py-2.5 font-medium">Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.signedUpAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{r.tier ? `${PRICE_TIER_LABEL[r.tier]} · ${pkr(r.tier === "PK" ? s.amountPk : s.amountWorld)}` : ""}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STATE_TONE[r.state]}>{stateWords(r)}</Badge>
                    {canAppeal && r.canAppeal && !r.appealed && <Button size="sm" variant="outline" className="ml-2" onClick={() => appeal.mutate(r.id)} loading={appeal.isPending && appeal.variables === r.id}>Appeal</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <LoadMore hasMore={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} />
    </section>
  );
}

/* ----------------------------------------------- payouts (AF 4.3) ----------------------------------------------- */

const HELD_REASON: Record<NonNullable<Payout["heldReason"]>, (s: AffiliateSettings) => string> = {
  ADMIN: (s) => `It will be looked at within ${s.payoutHoldDays} days. You do not need to do anything.`,
  BOUNCED: () => "The bank could not accept the transfer. Please check your IBAN and account holder name.",
  BANK_CHANGE: (s) => AF_MESSAGES.BANK_HOLD(s.bankChangeHoldDays),
  STOPPED: () => "It is held while your appeal is open.",
};

export function PayoutsList({ s }: { s: AffiliateSettings }) {
  const q = useQuery({ queryKey: ["affiliate-payouts"], queryFn: affiliateService.payouts });
  return (
    <section aria-labelledby="af-pay">
      <h2 id="af-pay" className="text-section-title mb-1">Payouts</h2>
      <p className="mb-3 text-caption">Minimum payout {pkr(s.payoutMin)}, before tax. A smaller total waits for next month.</p>
      {q.isLoading ? <Skeleton className="h-24 w-full" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface"><EmptyState title="No payouts yet" description="Your first payout appears here once your ready total reaches the minimum." /></div>
      ) : (
        <ul className="space-y-3">
          {q.data!.map((p) => (
            <li key={p.id} className="rounded-2xl border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{formatDate(p.date)}</span>
                <Badge tone={p.state === "PAID" ? "success" : "warning"}>{p.state === "PAID" ? "Paid" : "Held"}</Badge>
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2">
                <div><dt className="text-caption">Gross</dt><dd className="tabular-nums">{pkr(p.gross)}</dd></div>
                <div><dt className="text-caption">Tax deducted</dt><dd className="tabular-nums">{pkr(p.tax)}</dd></div>
                <div><dt className="text-caption">Amount sent</dt><dd className="tabular-nums">{pkr(p.net)}</dd></div>
              </dl>
              <p className="mt-2 text-caption">Sent to IBAN ending {p.ibanLast4}</p>
              {p.state === "HELD" && p.heldReason && <p className="mt-1 text-caption">{HELD_REASON[p.heldReason](s)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* -------------------------------------------- my details + bank change -------------------------------------------- */

export function DetailsCard({ p, s, canEdit }: { p: AffiliateProfile; s: AffiliateSettings; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardBody className="space-y-3">
        <h2 className="text-section-title">My details</h2>
        {/* AF 4.3 shows these in full to their owner. */}
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-caption">WhatsApp number</dt><dd>{formatPhone(p.phone)}</dd></div>
          <div><dt className="text-caption">CNIC</dt><dd>{formatCnic(p.cnic)}</dd></div>
          <div><dt className="text-caption">IBAN</dt><dd className="break-all">{p.iban}</dd></div>
          <div><dt className="text-caption">Account holder</dt><dd>{p.accountHolder}</dd></div>
        </dl>
        <p className="text-caption">Phone number and CNIC cannot be changed. To use different ones, leave the programme and join again.</p>
        {p.bankHoldUntil && new Date(p.bankHoldUntil) > new Date() && <Notice tone="warning">{AF_MESSAGES.BANK_HOLD(s.bankChangeHoldDays)} Payouts resume after {formatDate(p.bankHoldUntil)}.</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && <Button variant="outline" onClick={() => setOpen(true)}>Change bank details</Button>}
          <Link href="/affiliate-policy" className="text-sm underline">Affiliate Commission Policy</Link>
        </div>
      </CardBody>
      {open && <BankModal s={s} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function BankModal({ s, onClose }: { s: AffiliateSettings; onClose: () => void }) {
  const qc = useQueryClient();
  const f = useForm<BankForm>({ resolver: zodResolver(bankSchema), defaultValues: { iban: "", accountHolder: "" } });
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const e = f.formState.errors;
  const sendCode = useMutation({ mutationFn: affiliateService.requestBankChangeCode, onSuccess: (c) => setChallengeId(c.challengeId), onError: (er) => toast.error("Could not send the code", errorMessage(er)) });
  const save = useMutation({
    mutationFn: (v: BankForm) => affiliateService.changeBank({ ...v, challengeId: challengeId!, code }, s.bankChangeHoldDays),
    onSuccess: () => { toast.success("Bank details changed", AF_MESSAGES.BANK_HOLD(s.bankChangeHoldDays)); void qc.invalidateQueries({ queryKey: ["affiliate-me"] }); void qc.invalidateQueries({ queryKey: ["affiliate-payouts"] }); onClose(); },
    onError: (er) => { const m = errorMessage(er); if (/bank account/.test(m)) f.setError("iban", { message: m }); else setCodeError(m); },
  });
  const holder = f.watch("accountHolder");
  return (
    <Modal open onClose={onClose} title="Change bank details" description={`A code is sent to your email address. Payouts pause for ${s.bankChangeHoldDays} days after the change.`}>
      <form onSubmit={f.handleSubmit((v) => { if (!challengeId || code.length !== 6) { setCodeError("Enter the 6-digit code."); return; } setCodeError(""); save.mutate(v); })} className="space-y-4" noValidate>
        <Field label="New IBAN" htmlFor="af-b-iban" required error={e.iban?.message}><Input id="af-b-iban" autoComplete="off" invalid={!!e.iban} {...f.register("iban")} /></Field>
        <Field label="Account holder name" htmlFor="af-b-holder" required error={e.accountHolder?.message} count={{ value: holder.length, max: AF.NAME_MAX }}>
          <Input id="af-b-holder" maxLength={AF.NAME_MAX} autoComplete="off" invalid={!!e.accountHolder} {...f.register("accountHolder")} />
        </Field>
        {challengeId ? (
          <Field label="6-digit code" htmlFor="af-b-code" required error={codeError}><Input id="af-b-code" inputMode="numeric" maxLength={6} value={code} onChange={(ev) => setCode(ev.target.value.replace(/\D/g, ""))} invalid={!!codeError} /></Field>
        ) : (
          <Button variant="outline" onClick={() => sendCode.mutate()} loading={sendCode.isPending}>Send code by email</Button>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!challengeId} loading={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------- leave (AF 6.7) ------------------------------------------------- */

export function LeaveSection({ onLeft }: { onLeft: () => void }) {
  const [open, setOpen] = useState(false);
  const leave = useMutation({
    mutationFn: affiliateService.leave,
    onSuccess: () => { setOpen(false); onLeft(); },
    onError: (e) => toast.error("Could not leave", errorMessage(e)),
  });
  return (
    <>
      <div><Button variant="outline" onClick={() => setOpen(true)}>Leave the programme</Button></div>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} onConfirm={() => leave.mutate()} loading={leave.isPending} tone="danger" title="Leave the programme?" description={AF_MESSAGES.LEAVE_WARNING} confirmLabel="Leave the programme" />
    </>
  );
}

