import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type {
  Affiliate,
  AffiliateAction,
  AffiliateAppealContext,
  AffiliateFilters,
  AffiliateReport,
  AffiliateRow,
  AffiliateSummary,
  Payout,
  PayoutDetail,
  Referral,
  WatchRow,
} from "@/types/affiliate";
import type { PermissionKey } from "@/types/permission";
import { BANK_REFERENCE_EDIT_HOURS, PAYOUT_NOT_SET_MESSAGE, WATCH_MIN_REVERSALS } from "@/constants/affiliates";
import { delay, fail } from "./mock/delay";
import { affiliateNumber, affiliateReports, affiliates, daysUnused, monthKey, payouts, summaryCounters } from "./mock/affiliates";
import { auditRows, recordAudit } from "./mock/audit";
import type { AuditRow } from "@/types/audit";
import { pushAlert } from "./mock/alerts";
import { currentActor, matches, nextId } from "./mock/helpers";
import { effectivePermissions, useSessionStore } from "@/stores/session.store";
import { toCsv } from "@/lib/format";
import { settings } from "./mock/settings";

const DAY = 86_400_000;

/** The mock enforces the same keys the screens use (Rulebook 14.6.1), so a hand-built request cannot skip them. */
function need(key: PermissionKey): Promise<never> | null {
  return effectivePermissions(useSessionStore.getState()).includes(key) ? null : fail(403, "FORBIDDEN", "Your roles do not hold the key for this action.");
}

function find(id: string): Affiliate | undefined {
  return affiliates.find((a) => a.id === id);
}

const isLive = (r: Referral) => r.state === "Signed up" || r.state === "Earned · waiting" || r.state === "Ready to pay";
const strikes12m = (a: Affiliate) => a.strikes.filter((s) => Date.now() - new Date(s.at).getTime() < 365 * DAY).length;

function addHistory(a: Affiliate, text: string, byAdmin = true) {
  a.history.unshift({ id: nextId("ah"), at: new Date().toISOString(), text, adminName: byAdmin ? currentActor().name : undefined });
}

/** AF 5.4.1: the minimum does not apply to Left, Closed, a Joining-condition Removal, or a switched-off programme. */
function exemptFromMinimum(a: Affiliate): boolean {
  return a.state === "Left" || (a.state === "Removed" && a.stopKind === "Joining condition") || settings.find((s) => s.key === "AFFILIATE_ENABLED")?.value === "Off";
}

/** AF 5.4.1: when a referral leaves a Listed or Held row, gross is worked out again; under the minimum, the row is Cancelled. */
function recompute(p: Payout) {
  if (p.state !== "Listed" && p.state !== "Held") return;
  const a = find(p.affiliateId);
  const refs = a?.referrals.filter((r) => r.payoutId === p.id && r.state === "Ready to pay") ?? [];
  p.referralIds = refs.map((r) => r.id);
  p.gross = refs.reduce((s, r) => s + (r.amount ?? 0), 0);
  if (a && (p.gross === 0 || (p.gross < affiliateNumber("AFFILIATE_PAYOUT_MIN") && !exemptFromMinimum(a)))) {
    p.state = "Cancelled";
    refs.forEach((r) => (r.payoutId = undefined));
  }
}

const recomputeFor = (a: Affiliate) => payouts.filter((p) => p.affiliateId === a.id).forEach(recompute);

function toNotPaid(a: Affiliate, filter: (r: Referral) => boolean, reason: Referral["notPaidReason"]) {
  for (const r of a.referrals.filter((x) => isLive(x) && filter(x))) {
    r.state = "Not paid";
    r.notPaidReason = reason;
    r.payoutId = undefined;
  }
}

/** AF 5.1.1 Stopped to Removed, with the AF 5.1.2 exception for a Joining-condition Stop. */
function finishRemoval(a: Affiliate) {
  const joining = a.stopKind === "Joining condition";
  a.state = "Removed";
  toNotPaid(a, (r) => !joining || r.state !== "Ready to pay", "Affiliate removed");
  for (const p of payouts.filter((x) => x.affiliateId === a.id && (x.state === "Listed" || x.state === "Held"))) {
    if (joining) {
      if (p.holdReason === "Affiliate stopped") {
        p.state = "Listed";
        p.holdReason = undefined;
      }
      recompute(p);
    } else p.state = "Cancelled";
  }
}

function backToActive(a: Affiliate, newLink: boolean) {
  a.state = "Active";
  a.stopKind = undefined;
  a.stoppedAt = undefined;
  a.strikes = [];
  if (newLink) a.code = Math.random().toString(36).slice(2, 12).padEnd(10, "0");
  for (const p of payouts.filter((x) => x.affiliateId === a.id && x.holdReason === "Affiliate stopped")) {
    p.state = "Listed";
    p.holdReason = undefined;
  }
}

/** The daily job (AF 8.1): closes unused links and ends unanswered Stops. Run on every list so the mock shows its effect. */
function runDailyJob() {
  const inactiveDays = affiliateNumber("AFFILIATE_INACTIVE_DAYS");
  const appealDays = affiliateNumber("AFFILIATE_APPEAL_DAYS");
  for (const a of affiliates) {
    if (a.state === "Active" && inactiveDays > 0 && daysUnused(a) >= inactiveDays && !a.referrals.some(isLive)) {
      a.state = "Left";
      a.history.unshift({ id: nextId("ah"), at: new Date().toISOString(), text: "Left the programme: link not used, closed automatically" });
      recordAudit({ action: "Affiliate closed for inactivity (automatic)", target: `Affiliate ${a.code}`, oldValue: "Active", newValue: "Left" });
    }
    if (a.state === "Stopped" && a.stoppedAt && Date.now() - new Date(a.stoppedAt).getTime() > appealDays * DAY && !hasOpenAppeal(a.id)) {
      finishRemoval(a);
      addHistory(a, "Removed: no appeal in time", false);
      recordAudit({ action: "Affiliate removed (appeal window passed)", target: `Affiliate ${a.code}`, oldValue: "Stopped", newValue: "Removed" });
    }
  }
}

/** Set by the moderation mock so the daily job does not remove an affiliate whose appeal is still open. */
const openAppealIds = new Set<string>(["aff-3"]);
export const hasOpenAppeal = (id: string) => openAppealIds.has(id);

function toRow(a: Affiliate): AffiliateRow {
  const amount = (r: Referral) => r.amount ?? 0;
  return {
    id: a.id,
    code: a.code,
    accountName: a.accountName,
    state: a.state,
    stopKind: a.stopKind,
    joinedAt: a.joinedAt,
    referrals: a.referrals.length,
    earned: a.referrals.filter((r) => ["Earned · waiting", "Ready to pay", "Paid"].includes(r.state)).reduce((s, r) => s + amount(r), 0),
    paid: a.referrals.filter((r) => r.state === "Paid").reduce((s, r) => s + amount(r), 0),
    strikes12m: strikes12m(a),
  };
}

function detail(p: Payout): PayoutDetail {
  const a = find(p.affiliateId)!;
  return { ...p, holderName: a.holderName, ibanMasked: a.ibanMasked, referrals: a.referrals.filter((r) => p.referralIds.includes(r.id)) };
}

/** AF 8.5: marked rows and big first payouts sit at the top. */
const markWeight = (p: Payout) => (find(p.affiliateId)?.referrals.some((r) => p.referralIds.includes(r.id) && r.marks.length > 0) ? 2 : 0) + (p.firstPayout && p.gross >= affiliateNumber("AFFILIATE_BIG_PAYOUT_PKR") ? 1 : 0);

export const affiliatesService = {
  async summary(scope: "month" | "all"): Promise<AffiliateSummary> {
    if (useMocks) {
      const inScope = (iso: string) => scope === "all" || iso.startsWith(monthKey());
      const all = affiliates.flatMap((a) => a.referrals);
      const showMoney = effectivePermissions(useSessionStore.getState()).includes("VIEW_MONEY_REPORTS");
      const paidRows = payouts.filter((p) => p.state === "Paid" && (scope === "all" || p.month === monthKey()));
      return delay({
        activeAffiliates: affiliates.filter((a) => a.state === "Active").length,
        newAffiliates: affiliates.filter((a) => inScope(a.joinedAt)).length,
        referredSignups: all.filter((r) => inScope(r.signedUpAt)).length,
        referredFirstPayments: all.filter((r) => r.amount !== undefined).length,
        strikes: affiliates.reduce((s, a) => s + a.strikes.length, 0),
        fakeMarks: summaryCounters.fakeMarks + all.filter((r) => r.notPaidReason === "Business not genuine").length,
        removals: summaryCounters.removals + affiliates.filter((a) => a.state === "Removed").length,
        appealsWon: summaryCounters.appealsWon,
        appealsLost: summaryCounters.appealsLost,
        money: showMoney
          ? {
              commissionEarned: all.filter((r) => ["Earned · waiting", "Ready to pay", "Paid"].includes(r.state)).reduce((s, r) => s + (r.amount ?? 0), 0),
              paidGross: paidRows.reduce((s, p) => s + p.gross, 0),
              paidTax: paidRows.reduce((s, p) => s + (p.tax ?? 0), 0),
              paidNet: paidRows.reduce((s, p) => s + (p.net ?? 0), 0),
              reversalsBeforePayout: all.filter((r) => r.notPaidReason === "Payment refunded").length,
            }
          : null,
      });
    }
    return api.get<AffiliateSummary>("/admin/affiliates/summary", { query: { scope } });
  },

  /** Search by code, phone or CNIC. A full CNIC typed in is matched on the server and shown masked (AF 11.3). */
  async list(filters: AffiliateFilters): Promise<AffiliateRow[]> {
    if (useMocks) {
      runDailyJob();
      const rows = affiliates
        .filter((a) => !filters.state || a.state === filters.state)
        .filter((a) => matches([a.code, a.phoneMasked, a.cnicMasked, a.accountName], filters.q))
        .map(toRow);
      return delay(rows);
    }
    return api.get<AffiliateRow[]>("/admin/affiliates", { query: { ...filters } });
  },

  async get(id: string): Promise<Affiliate> {
    if (useMocks) {
      const a = find(id);
      if (!a) return fail(404, "NOT_FOUND", "Affiliate not found.");
      return delay(a);
    }
    return api.get<Affiliate>(`/admin/affiliates/${id}`);
  },

  /** AF 11.3: the audit log for this one affiliate. */
  async auditOf(id: string): Promise<AuditRow[]> {
    if (useMocks) {
      const a = find(id);
      return delay(a ? auditRows.filter((r) => r.target.includes(`Affiliate ${a.code}`) || r.target.includes(`Payout ${a.code}`)) : []);
    }
    return api.get<AuditRow[]>(`/admin/affiliates/${id}/audit`);
  },

  async payoutsOf(affiliateId: string): Promise<Payout[]> {
    if (useMocks) return delay(payouts.filter((p) => p.affiliateId === affiliateId));
    return api.get<Payout[]>(`/admin/affiliates/${affiliateId}/payouts`);
  },

  /** AF 11.1: the full CNIC and IBAN, Super Admin only, each view logged. */
  async revealBank(id: string, reason: string): Promise<{ cnic: string; iban: string }> {
    if (useMocks) {
      const denied = need("VIEW_AFFILIATE_FULL_BANK");
      if (denied) return denied;
      const a = find(id);
      if (!a) return fail(404, "NOT_FOUND", "Affiliate not found.");
      recordAudit({ action: "Full CNIC and IBAN viewed", target: `Affiliate ${a.code}`, reason });
      const n = a.id.replace("aff-", "");
      return delay({ cnic: `42101-000000${n}-1`, iban: `PK00 DEMO 0000 0000 0000 000${n}` });
    }
    return api.post(`/admin/affiliates/${id}/reveal-bank`, { reason });
  },

  /** Stop, Close, Restart (AF 5.1.1). Each needs a typed reason and writes one audit row. */
  async changeState(id: string, action: AffiliateAction, reason: string, note: string): Promise<Affiliate> {
    if (useMocks) {
      const denied = need("MANAGE_AFFILIATE_STATE");
      if (denied) return denied;
      const a = find(id);
      if (!a) return fail(404, "NOT_FOUND", "Affiliate not found.");
      const before = a.state;
      if (action.kind === "stop") {
        if (a.state !== "Active") return fail(409, "BAD_STATE", "Only an Active affiliate can be stopped.");
        a.state = "Stopped";
        a.stopKind = action.stopKind;
        a.stoppedAt = new Date().toISOString();
        payouts.filter((p) => p.affiliateId === a.id && p.state === "Listed").forEach((p) => ((p.state = "Held"), (p.holdReason = "Affiliate stopped")));
        addHistory(a, `Stopped (${action.stopKind}): ${reason}`);
      } else if (action.kind === "close") {
        // AF 5.1.1: exactly as Leave. Ready money is sent whatever the amount, waiting money is lost, no appeal.
        if (a.state !== "Active") return fail(409, "BAD_STATE", "Only an Active affiliate can be closed.");
        a.state = "Left";
        toNotPaid(a, (r) => r.state !== "Ready to pay", "Left the programme");
        payouts.filter((p) => p.affiliateId === a.id && p.holdReason === "Affiliate stopped").forEach((p) => ((p.state = "Listed"), (p.holdReason = undefined)));
        addHistory(a, `Left the programme: closed by an admin (${reason})`);
      } else {
        if (a.state !== "Stopped" && a.state !== "Removed") return fail(409, "BAD_STATE", "Only a Stopped or Removed affiliate can be restarted.");
        const wasRemoved = a.state === "Removed";
        backToActive(a, wasRemoved);
        addHistory(a, wasRemoved ? `Restarted with a new link: ${reason}` : `Restarted: ${reason}`);
      }
      recomputeFor(a);
      recordAudit({
        action: action.kind === "stop" ? `Affiliate stopped (${action.stopKind})` : action.kind === "close" ? "Affiliate closed" : "Affiliate restarted",
        target: `Affiliate ${a.code}`,
        oldValue: before,
        newValue: a.state,
        reason,
        note: note || undefined,
      });
      return delay(a);
    }
    return api.post<Affiliate>(`/admin/affiliates/${id}/state`, { action, reason, note });
  },

  /** AF 8.6 / AF 5.2.1: Mark fake, or clear the mark. No admin attaches, moves or edits a referral (AF 11.2). */
  async referralMark(affiliateId: string, referralId: string, kind: "fake" | "clear", reason: string, note: string): Promise<Affiliate> {
    if (useMocks) {
      const denied = need("MARK_REFERRAL_FAKE");
      if (denied) return denied;
      const a = find(affiliateId);
      const r = a?.referrals.find((x) => x.id === referralId);
      if (!a || !r) return fail(404, "NOT_FOUND", "Referral not found.");
      if (kind === "fake") {
        if (r.state !== "Earned · waiting" && r.state !== "Ready to pay") return fail(409, "BAD_STATE", "Only a waiting or ready referral can be marked fake.");
        r.stateBeforeMark = r.state;
        r.state = "Not paid";
        r.notPaidReason = "Business not genuine";
        addHistory(a, "A referral was marked not genuine");
      } else {
        if (r.notPaidReason !== "Business not genuine" || !r.stateBeforeMark) return fail(409, "BAD_STATE", "This referral has no fake mark to clear.");
        r.state = r.stateBeforeMark;
        r.notPaidReason = undefined;
        r.stateBeforeMark = undefined;
        // The hold days do not start again; a Ready referral rejoins its row only while that row is still open.
        const row = payouts.find((p) => p.id === r.payoutId);
        if (!row || (row.state !== "Listed" && row.state !== "Held")) r.payoutId = undefined;
        addHistory(a, "A fake mark was cleared by an admin");
      }
      recomputeFor(a);
      recordAudit({ action: kind === "fake" ? "Referral marked fake" : "Referral mark cleared", target: `Affiliate ${a.code} · referral ${r.id}`, newValue: r.state, reason, note: note || undefined });
      return delay(a);
    }
    return api.post<Affiliate>(`/admin/affiliates/${affiliateId}/referrals/${referralId}/mark`, { kind, reason, note });
  },

  async payouts(month: string): Promise<Payout[]> {
    if (useMocks) {
      const rows = payouts
        .filter((p) => p.month === month)
        .sort((a, b) => markWeight(b) - markWeight(a))
        .map((p) => ({ ...p, marked: find(p.affiliateId)?.referrals.filter((r) => p.referralIds.includes(r.id) && r.marks.length > 0).length ?? 0 }));
      return delay(rows);
    }
    return api.get<Payout[]>("/admin/affiliates/payouts", { query: { month } });
  },

  async payout(id: string): Promise<PayoutDetail> {
    if (useMocks) {
      const p = payouts.find((x) => x.id === id);
      return p ? delay(detail(p)) : fail(404, "NOT_FOUND", "Payout not found.");
    }
    return api.get<PayoutDetail>(`/admin/affiliates/payouts/${id}`);
  },

  /** AF 5.4 / AF 13 / AF15: Hold (admin or bounced), and Release (admin hold, or a bounce the bank caused). */
  async payoutHold(id: string, kind: "hold" | "release", reason: string, note: string): Promise<PayoutDetail> {
    if (useMocks) {
      const denied = need("HOLD_AFFILIATE_PAYOUT");
      if (denied) return denied;
      const p = payouts.find((x) => x.id === id);
      if (!p) return fail(404, "NOT_FOUND", "Payout not found.");
      const a = find(p.affiliateId)!;
      if (kind === "hold") {
        if (p.state !== "Listed") return fail(409, "BAD_STATE", "Only a Listed row can be held.");
        p.state = "Held";
        // AF 13: a bounce ends only after the affiliate changes the details and the bank-change hold passes.
        p.holdReason = reason === "Bank rejected" ? "Bank rejected" : "Admin hold";
        p.heldUntil = p.holdReason === "Admin hold" ? new Date(Date.now() + affiliateNumber("AFFILIATE_PAYOUT_HOLD_DAYS") * DAY).toISOString() : undefined;
      } else {
        if (p.state !== "Held" || (p.holdReason !== "Admin hold" && p.holdReason !== "Bank rejected")) return fail(409, "BAD_STATE", "Only an admin hold or a bounced transfer can be released by hand.");
        p.state = "Listed";
        p.holdReason = undefined;
        p.heldUntil = undefined;
      }
      recordAudit({ action: kind === "hold" ? "Payout row held" : "Payout row released", target: `Payout ${p.code} ${p.month}`, newValue: p.state, reason, note: note || undefined });
      void a;
      return delay(detail(p));
    }
    return api.post<PayoutDetail>(`/admin/affiliates/payouts/${id}/${kind}`, { reason, note });
  },

  /** AF 8.6: the three buttons on a marked referral inside a payout row. */
  async markedReferral(payoutId: string, referralId: string, kind: "pay" | "hold30" | "fake", reason: string, note: string): Promise<PayoutDetail> {
    if (useMocks) {
      const denied = need(kind === "fake" ? "MARK_REFERRAL_FAKE" : "HOLD_AFFILIATE_PAYOUT");
      if (denied) return denied;
      const p = payouts.find((x) => x.id === payoutId);
      const a = p && find(p.affiliateId);
      const r = a?.referrals.find((x) => x.id === referralId);
      if (!p || !a || !r) return fail(404, "NOT_FOUND", "Referral not found.");
      if (kind === "pay") r.marks = [];
      else if (kind === "hold30") {
        r.state = "Earned · waiting";
        r.payableAfter = new Date(Date.now() + affiliateNumber("AFFILIATE_PAYOUT_HOLD_DAYS") * DAY).toISOString();
        r.payoutId = undefined;
        r.marks = [];
      } else {
        r.stateBeforeMark = r.state;
        r.state = "Not paid";
        r.notPaidReason = "Business not genuine";
        r.payoutId = undefined;
        addHistory(a, "A referral was marked not genuine");
      }
      recompute(p);
      recordAudit({ action: kind === "pay" ? "Marked referral: Pay" : kind === "hold30" ? "Marked referral: Hold for 30 days" : "Marked referral: Mark fake", target: `Affiliate ${a.code} · referral ${r.id}`, reason, note: note || undefined });
      return delay(detail(p));
    }
    return api.post<PayoutDetail>(`/admin/affiliates/payouts/${payoutId}/referrals/${referralId}/${kind}`, { reason, note });
  },

  /** AF 7.6: a Super Admin sends the transfer and types the bank reference. Blocked while the tax rate is empty (AF 13). */
  async markPaid(id: string, bankReference: string, reason: string, note: string): Promise<PayoutDetail> {
    if (useMocks) {
      const denied = need("MARK_PAYOUT_PAID");
      if (denied) return denied;
      const p = payouts.find((x) => x.id === id);
      if (!p) return fail(404, "NOT_FOUND", "Payout not found.");
      const pct = settings.find((s) => s.key === "AFFILIATE_TAX_PERCENT")?.value ?? "";
      if (pct.trim() === "") return fail(409, "TAX_NOT_SET", PAYOUT_NOT_SET_MESSAGE);
      if (p.state !== "Listed") return fail(409, "BAD_STATE", "Only a Listed row can be marked Paid.");
      if (!bankReference.trim()) return fail(422, "REFERENCE_REQUIRED", "Enter the bank reference number.");
      const a = find(p.affiliateId)!;
      p.tax = Math.round((p.gross * Number(pct)) / 100);
      p.net = p.gross - p.tax;
      p.state = "Paid";
      p.bankReference = bankReference.trim();
      p.paidAt = new Date().toISOString();
      a.referrals.filter((r) => p.referralIds.includes(r.id)).forEach((r) => (r.state = "Paid"));
      addHistory(a, "Payout sent");
      recordAudit({ action: "Payout marked Paid", target: `Payout ${p.code} ${p.month}`, newValue: `Gross ${p.gross}, tax ${p.tax}, net ${p.net}`, reason, note: `Bank reference ${p.bankReference}${note ? `. ${note}` : ""}` });
      return delay(detail(p));
    }
    return api.post<PayoutDetail>(`/admin/affiliates/payouts/${id}/mark-paid`, { bankReference, reason, note });
  },

  /** AF 13: the reference can be corrected for 24 hours; after that a note in the audit log is the only correction. */
  async editReference(id: string, bankReference: string, reason: string): Promise<PayoutDetail> {
    if (useMocks) {
      const denied = need("MARK_PAYOUT_PAID");
      if (denied) return denied;
      const p = payouts.find((x) => x.id === id);
      if (!p || p.state !== "Paid" || !p.paidAt) return fail(404, "NOT_FOUND", "Paid payout not found.");
      if (Date.now() - new Date(p.paidAt).getTime() > BANK_REFERENCE_EDIT_HOURS * 3_600_000) return fail(409, "LOCKED", "The reference is fixed after 24 hours.");
      recordAudit({ action: "Payout bank reference corrected", target: `Payout ${p.code} ${p.month}`, oldValue: p.bankReference, newValue: bankReference, reason });
      p.bankReference = bankReference.trim();
      return delay(detail(p));
    }
    return api.post<PayoutDetail>(`/admin/affiliates/payouts/${id}/reference`, { bankReference, reason });
  },

  /** AP 4.19: the one download with names and full IBANs. Super Admin only, every download logged. */
  async csv(month: string, reason: string): Promise<{ filename: string; csv: string }> {
    if (useMocks) {
      const denied = need("DOWNLOAD_AFFILIATE_CSV");
      if (denied) return denied;
      const rows = payouts.filter((p) => p.month === month && p.state === "Listed");
      recordAudit({ action: "Affiliate payout CSV downloaded", target: `Payouts ${month}`, newValue: `${rows.length} rows`, reason });
      const csv = toCsv(
        ["Affiliate code", "Account holder name", "IBAN", "Net amount (PKR)"],
        rows.map((p) => [p.code, find(p.affiliateId)?.holderName ?? "", `PK00 DEMO 0000 0000 0000 000${p.affiliateId.replace("aff-", "")}`, p.net ?? p.gross]),
      );
      return delay({ filename: `affiliate-payouts-${month}.csv`, csv });
    }
    return api.post(`/admin/affiliates/payouts/csv`, { month, reason });
  },

  /** Whether AFFILIATE_TAX_PERCENT has a value; Mark Paid is blocked while it is empty (AF 13). */
  async taxSet(): Promise<boolean> {
    if (useMocks) return delay((settings.find((s) => s.key === "AFFILIATE_TAX_PERCENT")?.value ?? "").trim() !== "", 120);
    return api.get<boolean>("/admin/affiliates/tax-set");
  },

  /** AF 8.3 and AF 8.11: many reversals before payout, or many removed businesses. */
  async watch(): Promise<WatchRow[]> {
    if (useMocks) {
      const rows = affiliates
        .filter((a) => a.reversals12m >= WATCH_MIN_REVERSALS && a.reversals12m * 2 >= a.earnedSales12m)
        .map((a) => ({ affiliateId: a.id, code: a.code, reversals12m: a.reversals12m, removedBusinesses12m: a.removedBusinesses12m, earnedSales12m: a.earnedSales12m, why: "10 or more refunds in 12 months and at least half of earned sales" }));
      const removed = affiliates.filter((a) => a.removedBusinesses12m >= WATCH_MIN_REVERSALS && !rows.some((r) => r.affiliateId === a.id));
      return delay([...rows, ...removed.map((a) => ({ affiliateId: a.id, code: a.code, reversals12m: a.reversals12m, removedBusinesses12m: a.removedBusinesses12m, earnedSales12m: a.earnedSales12m, why: "Many removed businesses" }))]);
    }
    return api.get<WatchRow[]>("/admin/affiliates/watch");
  },

  /** AF 6.8: reports about behaviour. An admin judges each one; nothing is automatic. */
  async reports(): Promise<AffiliateReport[]> {
    if (useMocks) return delay([...affiliateReports].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)));
    return api.get<AffiliateReport[]>("/admin/affiliates/reports");
  },

  async dismissReport(id: string, reason: string, note: string): Promise<void> {
    if (useMocks) {
      const denied = need("MANAGE_AFFILIATE_STATE");
      if (denied) return denied;
      const r = affiliateReports.find((x) => x.id === id);
      if (!r || r.state !== "Open") return fail(409, "BAD_STATE", "This report is already closed.");
      r.state = "Dismissed";
      recordAudit({ action: "Affiliate report dismissed", target: `Affiliate ${r.code}`, reason, note: note || undefined });
      return delay(undefined);
    }
    return api.post<void>(`/admin/affiliates/reports/${id}/dismiss`, { reason, note });
  },

  /** A report leads to a Stop only when an admin presses Stop on the affiliate; this marks the report as acted on. */
  markReportActed(affiliateId: string) {
    for (const r of affiliateReports) if (r.affiliateId === affiliateId && r.state === "Open") r.state = "Led to Stop";
  },

  /** AF 8.8 / 11.4: apply an appeal decision made in the ordinary Appeals queue. */
  applyAppealOutcome(ctx: AffiliateAppealContext, action: "uphold" | "overturn") {
    const a = find(ctx.affiliateId);
    if (!a) return;
    openAppealIds.delete(a.id);
    if (ctx.kind === "Stop") {
      if (action === "overturn") {
        backToActive(a, false);
        addHistory(a, "Appeal accepted: link works again", false);
        summaryCounters.appealsWon += 1;
      } else {
        finishRemoval(a);
        addHistory(a, "Appeal not accepted: removed from the programme", false);
        summaryCounters.appealsLost += 1;
      }
    } else if (ctx.referralId) {
      const r = a.referrals.find((x) => x.id === ctx.referralId);
      if (action === "overturn" && r?.stateBeforeMark) {
        r.state = r.stateBeforeMark;
        r.notPaidReason = undefined;
        r.stateBeforeMark = undefined;
        addHistory(a, "Appeal accepted: a referral counts again", false);
        summaryCounters.appealsWon += 1;
      } else {
        addHistory(a, "Appeal not accepted: a referral stays unpaid", false);
        summaryCounters.appealsLost += 1;
      }
    }
    recomputeFor(a);
  },

  /** AF 11.6: switching the programme off, applied when AFFILIATE_ENABLED is saved as Off. */
  onProgrammeSwitched(value: string) {
    if (value !== "Off") return;
    for (const a of affiliates) toNotPaid(a, (r) => r.state === "Signed up", "Programme ended");
    pushAlert({ type: "affiliate_programme_off", severity: "warning", title: "Affiliate programme switched off", description: "Join and Share stopped. Signed-up referrals became Not paid (Programme ended); earned money is still paid.", href: "/affiliates", kind: "general", emailed: true, audience: "VIEW_AFFILIATES" });
  },

  /** The stop of an affiliate appeal mirrors into the ordinary Appeals queue elsewhere (AP 4.3). */
  openAppeal(id: string) {
    openAppealIds.add(id);
  },
};
