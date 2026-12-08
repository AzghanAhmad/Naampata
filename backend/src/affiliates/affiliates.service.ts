import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Affiliate, AffiliatePayout, AffiliatePayoutStatus, AffiliateStatus, Prisma, User } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";

type AffiliateWithUser = Affiliate & { user: Pick<User, "displayName"> };
type PayoutWithAffiliate = AffiliatePayout & { affiliate: Pick<Affiliate, "code" | "userId"> };

const STATE_LABEL: Record<AffiliateStatus, string> = { PENDING: "Pending", ACTIVE: "Active", SUSPENDED: "Stopped" };
const PAYOUT_LABEL: Record<AffiliatePayoutStatus, string> = { PENDING: "Listed", HELD: "Held", PAID: "Paid" };
const STATE_FROM_LABEL: Record<string, AffiliateStatus> = { Pending: "PENDING", Active: "ACTIVE", Stopped: "SUSPENDED" };

/** Affiliates and their payouts, shaped for the admin screens. Referral counters are filled by the join and sign-up flow. */
@Injectable()
export class AffiliatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private row(a: AffiliateWithUser, paid: number) {
    return {
      id: a.id,
      code: a.code,
      accountName: a.user.displayName,
      state: STATE_LABEL[a.status],
      stopKind: a.status === "SUSPENDED" ? "Policy breach" : undefined,
      joinedAt: a.createdAt,
      signups: a.signups,
      referredBusinesses: a.referredBusinesses,
      referrals: a.signups,
      earned: a.earned,
      paid,
      strikes12m: 0,
    };
  }

  private async paidByAffiliate(ids: string[]) {
    const sums = await this.prisma.affiliatePayout.groupBy({ by: ["affiliateId"], where: { affiliateId: { in: ids }, status: "PAID" }, _sum: { gross: true } });
    return new Map(sums.map((s) => [s.affiliateId, s._sum.gross ?? 0]));
  }

  async list(q: { q?: string; state?: string }) {
    const where: Prisma.AffiliateWhereInput = {
      status: q.state ? STATE_FROM_LABEL[q.state] : undefined,
      OR: q.q?.trim() ? [{ code: { contains: q.q.trim(), mode: "insensitive" } }, { user: { displayName: { contains: q.q.trim(), mode: "insensitive" } } }] : undefined,
    };
    const rows = await this.prisma.affiliate.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { displayName: true } } } });
    const paid = await this.paidByAffiliate(rows.map((r) => r.id));
    return rows.map((r) => this.row(r, paid.get(r.id) ?? 0));
  }

  async get(id: string) {
    const a = await this.prisma.affiliate.findUnique({ where: { id }, include: { user: { select: { displayName: true } } } });
    if (!a) throw new NotFoundException("Affiliate not found.");
    const paid = (await this.paidByAffiliate([id])).get(id) ?? 0;
    const history = await this.prisma.auditLog.findMany({ where: { resourceType: "Affiliate", resourceId: id }, orderBy: { createdAt: "desc" }, take: 50 });
    return {
      ...this.row(a, paid),
      accountId: a.userId,
      lastLinkActivityAt: a.updatedAt,
      phoneMasked: "—",
      cnicMasked: "—",
      ibanMasked: "—",
      holderName: a.user.displayName,
      strikes: [],
      reversals12m: 0,
      removedBusinesses12m: 0,
      earnedSales12m: a.earned,
      referrals: [],
      history: history.map((h) => ({ id: h.id, at: h.createdAt, text: `${h.action.replace(/_/g, " ").toLowerCase()}${h.reason ? ` · ${h.reason}` : ""}` })),
    };
  }

  async audited(id: string) {
    await this.mustFind(id);
    return this.prisma.auditLog.findMany({ where: { resourceType: "Affiliate", resourceId: id }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  /** approve (Pending to Active), stop (Active to Stopped), restart and close (Stopped back to Active / stays stopped). */
  async changeState(admin: Principal, id: string, kind: string, reason: string, note: string | undefined, client?: ClientInfoValue) {
    const a = await this.mustFind(id);
    const next: AffiliateStatus | null = kind === "approve" ? (a.status === "PENDING" ? "ACTIVE" : null) : kind === "stop" || kind === "close" ? (a.status !== "SUSPENDED" ? "SUSPENDED" : null) : kind === "restart" ? (a.status === "SUSPENDED" ? "ACTIVE" : null) : null;
    if (!["approve", "stop", "close", "restart"].includes(kind)) throw new BadRequestException("Unknown action.");
    if (!next) throw new ConflictException("This action is not available for the affiliate's current state.");
    if (!reason.trim()) throw new BadRequestException("A reason is required.");
    await this.prisma.$transaction(async (tx) => {
      await tx.affiliate.update({ where: { id }, data: { status: next, statusNote: reason.trim(), decidedById: admin.id, decidedAt: new Date() } });
      await this.audit.recordInTx(tx, {
        ...adminActor(admin, client),
        action: kind === "approve" ? "AFFILIATE_APPROVED" : kind === "restart" ? "AFFILIATE_RESTARTED" : "AFFILIATE_SUSPENDED",
        resourceType: "Affiliate",
        resourceId: id,
        oldValue: { status: a.status },
        newValue: { status: next },
        reason: reason.trim(),
        note: note?.trim() || null,
      });
    });
    return this.get(id);
  }

  private async mustFind(id: string) {
    const a = await this.prisma.affiliate.findUnique({ where: { id } });
    if (!a) throw new NotFoundException("Affiliate not found.");
    return a;
  }

  private payoutView(p: PayoutWithAffiliate) {
    return {
      id: p.id,
      affiliateId: p.affiliateId,
      code: p.affiliate.code,
      month: p.month,
      gross: p.gross,
      tax: null,
      net: null,
      state: PAYOUT_LABEL[p.status],
      holdReason: p.status === "HELD" ? "Admin hold" : undefined,
      firstPayout: false,
      referralIds: [] as string[],
      bankReference: p.bankReference ?? undefined,
      paidAt: p.paidAt ?? undefined,
    };
  }

  async payouts(month?: string, affiliateId?: string) {
    const rows = await this.prisma.affiliatePayout.findMany({ where: { month, affiliateId }, orderBy: [{ month: "desc" }, { createdAt: "desc" }], take: 300, include: { affiliate: { select: { code: true, userId: true } } } });
    return rows.map((p) => this.payoutView(p));
  }

  async payout(id: string) {
    const p = await this.prisma.affiliatePayout.findUnique({ where: { id }, include: { affiliate: { select: { code: true, userId: true, user: { select: { displayName: true } } } } } });
    if (!p) throw new NotFoundException("Payout not found.");
    return { ...this.payoutView(p), holderName: p.affiliate.user.displayName, ibanMasked: "—", referrals: [] };
  }

  async hold(admin: Principal, id: string, kind: "hold" | "release", reason: string, note: string | undefined, client?: ClientInfoValue) {
    const p = await this.prisma.affiliatePayout.findUnique({ where: { id } });
    if (!p) throw new NotFoundException("Payout not found.");
    const from: AffiliatePayoutStatus = kind === "hold" ? "PENDING" : "HELD";
    const to: AffiliatePayoutStatus = kind === "hold" ? "HELD" : "PENDING";
    if (p.status !== from) throw new ConflictException(kind === "hold" ? "Only a listed payout can be held." : "Only a held payout can be released.");
    if (!reason.trim()) throw new BadRequestException("A reason is required.");
    await this.prisma.$transaction(async (tx) => {
      await tx.affiliatePayout.update({ where: { id }, data: { status: to, holdReason: kind === "hold" ? reason.trim() : null } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: kind === "hold" ? "AFFILIATE_PAYOUT_HELD" : "AFFILIATE_PAYOUT_RELEASED", resourceType: "AffiliatePayout", resourceId: id, oldValue: { status: p.status }, newValue: { status: to }, reason: reason.trim(), note: note?.trim() || null });
    });
    return this.payout(id);
  }

  async markPaid(admin: Principal, id: string, bankReference: string, reason: string, note: string | undefined, client?: ClientInfoValue) {
    const p = await this.prisma.affiliatePayout.findUnique({ where: { id } });
    if (!p) throw new NotFoundException("Payout not found.");
    if (p.status !== "PENDING") throw new ConflictException("Only a listed payout can be marked paid.");
    if (!bankReference.trim()) throw new BadRequestException("Enter the bank reference number.");
    await this.prisma.$transaction(async (tx) => {
      await tx.affiliatePayout.update({ where: { id }, data: { status: "PAID", bankReference: bankReference.trim(), paidAt: new Date(), paidById: admin.id } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: "AFFILIATE_PAYOUT_PAID", resourceType: "AffiliatePayout", resourceId: id, oldValue: { status: p.status }, newValue: { status: "PAID", gross: p.gross }, reason: reason.trim() || "Marked paid", note: `Bank reference ${bankReference.trim()}${note ? `. ${note}` : ""}` });
    });
    return this.payout(id);
  }

  async summary() {
    const [active, all, businesses, earned, paid] = await Promise.all([
      this.prisma.affiliate.count({ where: { status: "ACTIVE" } }),
      this.prisma.affiliate.aggregate({ _sum: { signups: true }, _count: true }),
      this.prisma.affiliate.aggregate({ _sum: { referredBusinesses: true } }),
      this.prisma.affiliate.aggregate({ _sum: { earned: true } }),
      this.prisma.affiliatePayout.aggregate({ where: { status: "PAID" }, _sum: { gross: true } }),
    ]);
    return {
      activeAffiliates: active,
      newAffiliates: all._count,
      referredSignups: all._sum.signups ?? 0,
      referredFirstPayments: businesses._sum.referredBusinesses ?? 0,
      strikes: 0,
      fakeMarks: 0,
      removals: await this.prisma.affiliate.count({ where: { status: "SUSPENDED" } }),
      appealsWon: 0,
      appealsLost: 0,
      money: { commissionEarned: earned._sum.earned ?? 0, paidGross: paid._sum.gross ?? 0, paidTax: 0, paidNet: paid._sum.gross ?? 0, reversalsBeforePayout: 0 },
    };
  }
}
