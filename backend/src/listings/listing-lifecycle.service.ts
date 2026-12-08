import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { ActorType, ListingStatus, NotificationCategory } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { itemZone, venueCityId } from "./listing-timezone";

export const LIFECYCLE_INTERVAL_MS = 60_000;

/** The status a post must show at `now`, whatever the stored value says (compute-on-read fallback, OF 5.2). */
export function effectiveStatus<T extends { status: ListingStatus; endsAt?: Date | string | null }>(row: T, now = new Date()): ListingStatus {
  if ((row.status === ListingStatus.LIVE || row.status === ListingStatus.SCHEDULED) && row.endsAt && new Date(row.endsAt).getTime() <= now.getTime()) return ListingStatus.ENDED;
  return row.status;
}

/** Same row with the status it must show now. */
export function withEffectiveStatus<T extends { status: ListingStatus; endsAt?: Date | string | null }>(row: T, now = new Date()): T {
  const status = effectiveStatus(row, now);
  return status === row.status ? row : { ...row, status };
}

/**
 * Time-driven moves of offers, events, auctions and opportunities (OF 5.2). `@nestjs/schedule` is not installed, so a timer runs
 * once a minute. Every write is an UPDATE that only matches the old status, so two instances (or a repeated run) never move,
 * audit or notify the same post twice: only the run whose UPDATE changed the row continues.
 */
@Injectable()
export class ListingLifecycleService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(ListingLifecycleService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.NODE_ENV === "test" || process.env.LISTING_LIFECYCLE === "false") return;
    await this.safely(() => this.backfillTimeZones());
    await this.safely(() => this.runOnce());
    this.timer = setInterval(() => void this.safely(() => this.runOnce()), LIFECYCLE_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async safely(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      this.log.warn(`Listing lifecycle step failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Scheduled -> Live at the start time, Live/Scheduled -> Ended at the end time. Returns the counts. */
  async runOnce(now = new Date()): Promise<{ started: number; ended: number }> {
    if (this.running) return { started: 0, ended: 0 };
    this.running = true;
    try {
      let started = 0;
      let ended = 0;
      const due = await this.prisma.listing.findMany({
        where: { status: { in: [ListingStatus.LIVE, ListingStatus.SCHEDULED] }, endsAt: { lte: now } },
        select: { id: true, title: true, status: true, endsAt: true, business: { select: { ownerId: true } } },
        take: 500,
        orderBy: { endsAt: "asc" },
      });
      for (const l of due) {
        const res = await this.prisma.listing.updateMany({ where: { id: l.id, status: l.status }, data: { status: ListingStatus.ENDED } });
        if (res.count !== 1) continue; // another instance got there first
        ended++;
        await this.audit.record({
          actorType: ActorType.SYSTEM,
          action: "LISTING_ENDED",
          resourceType: "Listing",
          resourceId: l.id,
          oldValue: { status: l.status },
          newValue: { status: ListingStatus.ENDED },
          metadata: { endsAt: l.endsAt?.toISOString() },
        });
        try {
          await this.notifications.notify(l.business.ownerId, { category: NotificationCategory.LISTINGS, title: "Your post has ended", body: `"${l.title}" reached its end time and is now ended.`, href: "/business/posts" });
        } catch (e) {
          this.log.warn(`Owner notification failed for listing ${l.id}: ${(e as Error).message}`);
        }
      }
      // Scheduled posts whose start time has come (and that have not ended) go live.
      const go = await this.prisma.listing.updateMany({
        where: { status: ListingStatus.SCHEDULED, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        data: { status: ListingStatus.LIVE },
      });
      started = go.count;
      if (started || ended) this.log.log(`Listing lifecycle: ${started} started, ${ended} ended.`);
      return { started, ended };
    } finally {
      this.running = false;
    }
  }

  /**
   * Corrects the stored time zone of existing items to their listing's city zone (OF 5.6). Idempotent: items already right are
   * not touched. Logs how many were checked and fixed.
   */
  async backfillTimeZones(): Promise<{ checked: number; fixed: number }> {
    let checked = 0;
    let fixed = 0;
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.listing.findMany({
        take: 200,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        orderBy: { id: "asc" },
        select: { id: true, kind: true, details: true, business: { select: { location: { select: { city: { select: { timeZone: true } } } } } } },
      });
      if (!rows.length) break;
      cursor = rows[rows.length - 1].id;
      const venueIds = [...new Set(rows.map((r) => venueCityId(r.details)).filter((x): x is string => !!x))];
      const venues = venueIds.length ? new Map((await this.prisma.city.findMany({ where: { id: { in: venueIds } }, select: { id: true, timeZone: true } })).map((c) => [c.id, c.timeZone])) : new Map<string, string | null>();
      for (const r of rows) {
        checked++;
        const details = (r.details && typeof r.details === "object" && !Array.isArray(r.details) ? r.details : {}) as Record<string, unknown>;
        const vId = venueCityId(details);
        const zone = itemZone(r.kind, details, r.business.location?.city?.timeZone ?? null, vId ? (venues.get(vId) ?? null) : null);
        if (!zone || details.timezone === zone) continue;
        await this.prisma.listing.update({ where: { id: r.id }, data: { details: { ...details, timezone: zone } } });
        fixed++;
      }
    }
    this.log.log(`Item time zone backfill: ${checked} checked, ${fixed} corrected.`);
    return { checked, fixed };
  }
}
