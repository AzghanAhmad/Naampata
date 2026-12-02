import { Injectable, NotFoundException } from "@nestjs/common";
import { BusinessStatus, ListingKind, ListingStatus, PlanTier, Prisma, ReportStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AnalyticsWindow } from "./dto/analytics.dto";
import { floor, windowStart } from "./analytics.service";

type Cell = string | number;
interface Tile {
  label: string;
  value: number;
  format?: "number" | "percent";
  hint?: string;
}
interface Table {
  title: string;
  columns: string[];
  rows: Cell[][];
}
export interface SectionView {
  id: string;
  generatedAt: string;
  tiles: Tile[];
  bars?: { title: string; points: { label: string; value: number }[] };
  tables?: Table[];
  note?: string;
}

/** Sections the dashboard can compute from the platform tables. Revenue, store, provider and map reports have no source yet. */
export const SECTION_IDS = ["queue-health", "fraud", "duplicates", "offers", "events", "opportunities", "requests", "chat", "deletions", "marketing-email", "business-reports", "plan-money"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

const KIND_OF: Partial<Record<SectionId, ListingKind>> = { offers: ListingKind.OFFER, events: ListingKind.EVENT, opportunities: ListingKind.OPPORTUNITY };
const FLOOR_NOTE = "Counts that split people or posts below 5 show as “fewer than 5”.";
const hoursSince = (d: Date) => Math.round((Date.now() - d.getTime()) / 3_600_000);

@Injectable()
export class AnalyticsSectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async section(id: string, window: AnalyticsWindow): Promise<SectionView> {
    if (!(SECTION_IDS as readonly string[]).includes(id)) throw new NotFoundException("This report has no data source.");
    const from = windowStart(window);
    const created = from ? { createdAt: { gte: from } } : {};
    const base = { id, generatedAt: new Date().toISOString() };
    switch (id as SectionId) {
      case "queue-health":
        return { ...base, ...(await this.queueHealth()) };
      case "fraud":
        return { ...base, ...(await this.fraud(created)) };
      case "duplicates":
        return { ...base, ...(await this.duplicates()) };
      case "offers":
      case "events":
      case "opportunities":
        return { ...base, ...(await this.listingKind(KIND_OF[id as SectionId]!, created)) };
      case "requests":
        return { ...base, ...(await this.requests(created)) };
      case "chat":
        return { ...base, ...(await this.chat(created)) };
      case "deletions":
        return { ...base, ...(await this.deletions(from)) };
      case "marketing-email":
        return { ...base, ...(await this.marketing(from)) };
      case "business-reports":
        return { ...base, ...(await this.businessReports()) };
      case "plan-money":
        return { ...base, ...(await this.planSpread()) };
    }
  }

  private async queueHealth() {
    const open = [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW, ReportStatus.ESCALATED];
    const [openReports, escalated, appeals, checking, oldest, byTarget] = await Promise.all([
      this.prisma.report.count({ where: { status: { in: open } } }),
      this.prisma.report.count({ where: { status: ReportStatus.ESCALATED } }),
      this.prisma.appeal.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      this.prisma.review.count({ where: { status: "CHECKING" } }),
      this.prisma.report.findFirst({ where: { status: { in: open } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      this.prisma.report.groupBy({ by: ["targetType"], where: { status: { in: open } }, _count: { _all: true } }),
    ]);
    return {
      tiles: [
        { label: "Open reports", value: openReports },
        { label: "Escalated reports", value: escalated },
        { label: "Open appeals", value: appeals },
        { label: "Reviews being checked", value: checking },
        { label: "Oldest open report (hours)", value: oldest ? hoursSince(oldest.createdAt) : 0 },
      ],
      tables: [{ title: "Open reports by target", columns: ["Target", "Reports"], rows: byTarget.map((r) => [r.targetType, floor(r._count._all)]) }],
      note: `A snapshot of the queues right now. ${FLOOR_NOTE}`,
    };
  }

  private async fraud(created: Prisma.ReportWhereInput) {
    const from = (created as { createdAt?: { gte: Date } }).createdAt?.gte;
    const [byReason, failed, checking] = await Promise.all([
      this.prisma.report.groupBy({ by: ["reason"], where: created, _count: { _all: true }, orderBy: { _count: { reason: "desc" } } }),
      this.prisma.loginAttempt.count({ where: { success: false, ...(from ? { createdAt: { gte: from } } : {}) } }),
      this.prisma.review.count({ where: { status: "CHECKING" } }),
    ]);
    return {
      tiles: [
        { label: "Failed sign-ins", value: failed },
        { label: "Reviews held for checking", value: checking },
      ],
      tables: [{ title: "Reports by reason", columns: ["Reason", "Reports"], rows: byReason.map((r) => [r.reason, floor(r._count._all)]) }],
      note: `Per-IP counts and Threshold A reversals are not recorded. ${FLOOR_NOTE}`,
    };
  }

  private async duplicates() {
    const groups = await this.prisma.business.groupBy({ by: ["name"], where: { status: { in: [BusinessStatus.LIVE, BusinessStatus.PENDING] } }, _count: { _all: true }, having: { name: { _count: { gt: 1 } } }, orderBy: { _count: { name: "desc" } }, take: 25 });
    return {
      tiles: [{ label: "Names used by more than one business", value: groups.length }],
      tables: [{ title: "Business names that appear more than once", columns: ["Name", "Businesses"], rows: groups.map((g) => [g.name, g._count._all]) }],
      note: "Matching is on the exact business name. Same-name groups are signals for a human look, never a decision.",
    };
  }

  private async listingKind(kind: ListingKind, created: { createdAt?: { gte: Date } }) {
    const [createdN, live, cancelled, removed, byCategory, byStatus] = await Promise.all([
      this.prisma.listing.count({ where: { kind, ...created } }),
      this.prisma.listing.count({ where: { kind, status: ListingStatus.LIVE } }),
      this.prisma.listing.count({ where: { kind, status: ListingStatus.CANCELLED, ...created } }),
      this.prisma.listing.count({ where: { kind, status: ListingStatus.REMOVED, ...created } }),
      this.prisma.listing.groupBy({ by: ["categoryId"], where: { kind, ...created }, _count: { _all: true } }),
      this.prisma.listing.groupBy({ by: ["status"], where: { kind }, _count: { _all: true } }),
    ]);
    const cats = await this.prisma.listingCategory.findMany({ where: { id: { in: byCategory.map((c) => c.categoryId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
    const name = new Map(cats.map((c) => [c.id, c.name]));
    return {
      tiles: [
        { label: "Created in the window", value: createdN },
        { label: "Live now", value: live },
        { label: "Cancelled in the window", value: cancelled },
        { label: "Removed in the window", value: removed },
      ],
      bars: { title: "All of this kind, by state", points: byStatus.map((s) => ({ label: s.status, value: s._count._all })) },
      tables: [{ title: "Created by category", columns: ["Category", "Created"], rows: byCategory.sort((a, b) => b._count._all - a._count._all).map((c) => [c.categoryId ? (name.get(c.categoryId) ?? "Other") : "No category", floor(c._count._all)]) }],
      note: `Impressions and Recommended-sort use are not recorded. ${FLOOR_NOTE}`,
    };
  }

  private async requests(created: { createdAt?: { gte: Date } }) {
    const [posted, open, agg, byStatus] = await Promise.all([
      this.prisma.consumerRequest.count({ where: created }),
      this.prisma.consumerRequest.count({ where: { status: "OPEN" } }),
      this.prisma.consumerRequest.aggregate({ where: created, _sum: { matchedCount: true, responseCount: true }, _count: { _all: true } }),
      this.prisma.consumerRequest.groupBy({ by: ["scope"], where: created, _count: { _all: true } }),
    ]);
    const matched = agg._sum.matchedCount ?? 0;
    const responses = agg._sum.responseCount ?? 0;
    return {
      tiles: [
        { label: "Requests posted", value: posted },
        { label: "Open now", value: open },
        { label: "Deliveries to businesses", value: matched },
        { label: "Responses", value: responses },
        { label: "Response rate", value: matched ? Math.round((responses / matched) * 1000) / 10 : 0, format: "percent" as const, hint: "Responses per delivery" },
      ],
      tables: [{ title: "Posted by reach", columns: ["Reach", "Requests"], rows: byStatus.map((s) => [s.scope, floor(s._count._all)]) }],
      note: `Delivery time percentiles, gate blocks and upgrades are not recorded. ${FLOOR_NOTE}`,
    };
  }

  private async chat(created: { createdAt?: { gte: Date } }) {
    const [chats, messages, fromBusiness] = await Promise.all([
      this.prisma.chatThread.count({ where: created }),
      this.prisma.chatMessage.count({ where: created }),
      this.prisma.chatMessage.count({ where: { fromBusiness: true, ...created } }),
    ]);
    return {
      tiles: [
        { label: "New chats", value: chats },
        { label: "Messages sent", value: messages },
        { label: "Messages from businesses", value: fromBusiness },
        { label: "Business share of messages", value: messages ? Math.round((fromBusiness / messages) * 1000) / 10 : 0, format: "percent" as const },
      ],
      note: "Counts only; message text is never read here. Rejects and moderation times are not recorded.",
    };
  }

  private async deletions(from: Date | null) {
    const [requested, deleted, pending] = await Promise.all([
      this.prisma.user.count({ where: { deletionRequestedAt: from ? { gte: from } : { not: null } } }),
      this.prisma.user.count({ where: { deletedAt: from ? { gte: from } : { not: null } } }),
      this.prisma.user.count({ where: { status: "DELETION_PENDING" } }),
    ]);
    return { tiles: [{ label: "Deletions requested", value: requested }, { label: "Accounts deleted", value: deleted }, { label: "Waiting out the recovery period", value: pending }], note: "Counts only." };
  }

  private async marketing(from: Date | null) {
    const where = from ? { sentAt: { gte: from } } : { sentAt: { not: null } };
    const [sent, agg, failed] = await Promise.all([
      this.prisma.marketingCampaign.count({ where }),
      this.prisma.marketingCampaign.aggregate({ where, _sum: { reachedCount: true } }),
      this.prisma.marketingEmailLog.count({ where: { status: "FAILED", ...(from ? { createdAt: { gte: from } } : {}) } }),
    ]);
    return { tiles: [{ label: "Emails sent", value: sent }, { label: "People reached", value: agg._sum.reachedCount ?? 0 }, { label: "Failed deliveries", value: failed }], note: "Totals only. Opens are never counted (AP 12.13)." };
  }

  private async businessReports() {
    const [byPlan, byStatus, topCats] = await Promise.all([
      this.prisma.business.groupBy({ by: ["plan"], where: { status: BusinessStatus.LIVE }, _count: { _all: true } }),
      this.prisma.business.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.business.groupBy({ by: ["categoryId"], where: { status: BusinessStatus.LIVE }, _count: { _all: true }, orderBy: { _count: { categoryId: "desc" } }, take: 10 }),
    ]);
    const cats = await this.prisma.businessCategory.findMany({ where: { id: { in: topCats.map((c) => c.categoryId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
    const name = new Map(cats.map((c) => [c.id, c.name]));
    return {
      tiles: byPlan.map((p) => ({ label: `Live ${p.plan === PlanTier.PAID ? "Paid" : "Free"} businesses`, value: p._count._all })),
      bars: { title: "All businesses by state", points: byStatus.map((s) => ({ label: s.status, value: s._count._all })) },
      tables: [{ title: "Categories with the most live businesses", columns: ["Category", "Live businesses"], rows: topCats.map((c) => [c.categoryId ? (name.get(c.categoryId) ?? "Other") : "No category", c._count._all]) }],
      note: "Survival, feature use and owner activity are not recorded yet.",
    };
  }

  private async planSpread() {
    const byPlan = await this.prisma.business.groupBy({ by: ["plan"], where: { status: BusinessStatus.LIVE }, _count: { _all: true } });
    return { tiles: byPlan.map((p) => ({ label: `Live ${p.plan === PlanTier.PAID ? "Paid" : "Free"} businesses`, value: p._count._all })), note: "Plan spread only: no payments, renewals or day packs are recorded yet, so there is no money here." };
  }
}
