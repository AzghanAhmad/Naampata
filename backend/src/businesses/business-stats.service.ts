import { Injectable, Optional } from "@nestjs/common";
import { BusinessStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { ResponseMetricsService } from "../chats/response-metrics.service";

export type StatsWindow = "7d" | "30d" | "all";

/** The same visitor is counted once per business in this window (page reloads and back-navigation do not inflate it). */
export const VIEW_DEDUPE_MINUTES = 30;
const DAY_MS = 86_400_000;

export function windowFrom(window: StatsWindow, now = new Date()): Date | null {
  if (window === "all") return null;
  return new Date(now.getTime() - (window === "7d" ? 7 : 30) * DAY_MS);
}

/** Page views of a business and the owner's read of them. */
@Injectable()
export class BusinessStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    @Optional() private readonly metrics?: ResponseMetricsService,
  ) {}

  /**
   * Called by the browser when a public business page is shown (the page itself is rendered from a cached server
   * fetch, so the server fetch cannot count visitors). Staff of the business are not counted; a repeat visit by the
   * same account or browser key inside the dedupe window is not counted either.
   */
  async recordView(businessId: string, principal: Principal | undefined, viewerKey?: string): Promise<{ recorded: boolean }> {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { status: true, ownerId: true } });
    if (!business || business.status !== BusinessStatus.LIVE) return { recorded: false };
    const userId = principal?.type === "USER" ? principal.id : undefined;
    const key = viewerKey?.trim().slice(0, 100) || undefined;
    if (!userId && !key) return { recorded: false };

    if (userId) {
      if (business.ownerId === userId) return { recorded: false };
      const member = await this.prisma.businessMember.findUnique({ where: { businessId_userId: { businessId, userId } }, select: { id: true } });
      if (member) return { recorded: false };
    }

    const since = new Date(Date.now() - VIEW_DEDUPE_MINUTES * 60_000);
    const same = [...(userId ? [{ userId }] : []), ...(key ? [{ viewerKey: key }] : [])];
    const recent = await this.prisma.businessView.findFirst({ where: { businessId, createdAt: { gte: since }, OR: same }, select: { id: true } });
    if (recent) return { recorded: false };

    await this.prisma.businessView.create({ data: { businessId, userId, viewerKey: key ?? userId, source: "profile" } });
    return { recorded: true };
  }

  /** Numbers for the business's own team. Saves, shares and contacts are not tracked yet and report 0. */
  async stats(businessId: string, user: Principal, window: StatsWindow) {
    await this.access.requireMember(businessId, user.id);
    const from = windowFrom(window);
    const where = { businessId, ...(from ? { createdAt: { gte: from } } : {}) };
    const [views, visitorRows, saves] = await Promise.all([
      this.prisma.businessView.count({ where }),
      this.prisma.businessView.findMany({ where, distinct: ["viewerKey"], select: { viewerKey: true } }),
      this.prisma.savedItem.count({ where: { targetType: "BUSINESS", targetId: businessId, ...(from ? { createdAt: { gte: from } } : {}) } }),
    ]);
    // Private to the team (BL 9.26.2): rolling 30 days whatever the window; null below 5 leads.
    const response = this.metrics ? await this.metrics.forBusiness(businessId) : undefined;
    return {
      window, views, visitors: visitorRows.length, saves, shares: 0, contacts: 0,
      response: response && { medianMinutes: response.medianMinutes, rate: response.rate, leads: response.leads, windowDays: 30 },
    };
  }
}
