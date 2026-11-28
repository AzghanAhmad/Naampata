import { HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";

/** An account younger than this gets half the daily allowance (ML 6.10, Rulebook 7.6.1). */
const YOUNG_ACCOUNT_DAYS = 7;
const DEFAULT_LOADS_PER_DAY = 20;

export interface PinMapAllowance {
  allowed: true;
  used: number;
  limit: number;
}

/**
 * Maps JavaScript (web pin screen only) is billed per load, so the server decides whether this account may
 * open it again today. The web app asks here before it loads the Google script; the mobile app has no limit.
 */
@Injectable()
export class PinMapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Counts one pin-screen open, or refuses with 429 when today's allowance is used up. */
  async registerLoad(userId: string, now = new Date()): Promise<PinMapAllowance> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    if (!user) throw new NotFoundException("Account not found.");

    const base = await this.settings.get<number>("PIN_MAP_LOADS_PER_DAY", DEFAULT_LOADS_PER_DAY);
    const young = now.getTime() - user.createdAt.getTime() < YOUNG_ACCOUNT_DAYS * 24 * 3600_000;
    const limit = young ? Math.max(1, Math.floor(base / 2)) : base;
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const used = await this.prisma.$transaction(async (tx) => {
      const row = await tx.pinMapLoad.findUnique({ where: { userId_day: { userId, day } }, select: { count: true } });
      if ((row?.count ?? 0) >= limit) return null;
      const next = await tx.pinMapLoad.upsert({
        where: { userId_day: { userId, day } },
        create: { userId, day, count: 1 },
        update: { count: { increment: 1 } },
        select: { count: true },
      });
      return next.count;
    });
    if (used === null) throw new HttpException("You have opened the pin map too many times today. Try again tomorrow.", HttpStatus.TOO_MANY_REQUESTS);
    return { allowed: true, used, limit };
  }
}
