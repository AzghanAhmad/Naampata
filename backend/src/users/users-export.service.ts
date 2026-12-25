import { createHmac, timingSafeEqual } from "crypto";
import { HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ActorType } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { AppConfig } from "../config/configuration";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";

export const EXPORT_COOLDOWN_DAYS = 7;
const LINK_TTL_MS = 24 * 3_600_000;

/** "Download my data": one JSON file with everything held about the account, by direct download or an emailed link. */
@Injectable()
export class UsersExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  /** Everything about the account except secrets (password hash, tokens, session secrets). */
  async build(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, lastName: true, displayName: true, countryCode: true, phone: true, status: true, emailVerifiedAt: true, marketingOptIn: true, createdAt: true, lastLoginAt: true },
    });
    if (!user) throw new NotFoundException("Account not found.");
    const [profile, preferences, business, reviews, requests, messages, signIns] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { userId }, select: { avatarUrl: true, bio: true, timeZone: true, preferences: true } }),
      this.prisma.notificationPreference.findMany({ where: { userId }, select: { category: true, inApp: true, email: true } }),
      this.prisma.business.findFirst({ where: { ownerId: userId }, select: { id: true, name: true, slug: true, tagline: true, status: true, plan: true, contactEmail: true, contactPhone: true, whatsapp: true, createdAt: true } }),
      this.prisma.review.findMany({ where: { authorId: userId }, select: { id: true, businessId: true, listingId: true, rating: true, body: true, status: true, createdAt: true } }),
      this.prisma.consumerRequest.findMany({ where: { userId }, select: { id: true, title: true, description: true, status: true, createdAt: true } }),
      this.prisma.chatMessage.findMany({ where: { senderId: userId }, select: { id: true, threadId: true, body: true, createdAt: true }, take: 5000, orderBy: { createdAt: "asc" } }),
      this.prisma.loginAttempt.findMany({ where: { email: user.email, subjectType: "USER" }, select: { success: true, ipAddress: true, createdAt: true }, take: 200, orderBy: { createdAt: "desc" } }),
    ]);
    return { exportedAt: new Date().toISOString(), account: user, profile, notificationPreferences: preferences, business, reviews, requests, chatMessages: messages, signInHistory: signIns };
  }

  private sign(userId: string, exp: number) {
    const secret = this.config.get("jwt", { infer: true }).refreshSecret;
    return createHmac("sha256", secret).update(`data-export.${userId}.${exp}`).digest("hex");
  }

  /** Checks the emailed link's token and returns the account it belongs to. */
  verifyLink(token: string): string {
    const [userId, expRaw, sig] = (token ?? "").split(".");
    const exp = Number(expRaw);
    if (!userId || !sig || !Number.isFinite(exp) || exp < Date.now()) throw new UnauthorizedException("This download link has expired. Request a new one from your settings.");
    const expected = Buffer.from(this.sign(userId, exp));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new UnauthorizedException("This download link is not valid.");
    return userId;
  }

  /** Emails a 24-hour download link. One emailed export every 7 days. */
  async emailLink(userId: string, client: ClientInfoValue, requestOrigin?: string) {
    const last = await this.prisma.auditLog.findFirst({ where: { actorId: userId, action: "DATA_EXPORT_EMAILED" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    if (last) {
      const next = last.createdAt.getTime() + EXPORT_COOLDOWN_DAYS * 86_400_000;
      if (next > Date.now()) throw new HttpException({ code: "EXPORT_COOLDOWN", message: new Date(next).toISOString() }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) throw new NotFoundException("Account not found.");
    const exp = Date.now() + LINK_TTL_MS;
    // PUBLIC_API_URL wins when it is set. Without it the configured value is a localhost default that
    // is useless in an email, so use the address this request arrived on instead.
    const configured = process.env.PUBLIC_API_URL?.trim();
    const base = (configured || requestOrigin || this.config.get("uploads", { infer: true }).publicBase).replace(/\/+$/, "");
    const link = `${base}/api/v1/users/export/download?token=${encodeURIComponent(`${userId}.${exp}.${this.sign(userId, exp)}`)}`;
    const sent = await this.email.send({ to: user.email, subject: "Your NAAMPATA data export", text: `You asked for a copy of your NAAMPATA data.\n\nDownload it here (the link works for 24 hours):\n${link}\n\nIf you did not ask for this, you can ignore this message.` });
    await this.audit.record({ actorId: userId, actorType: ActorType.USER, action: "DATA_EXPORT_EMAILED", resourceType: "User", resourceId: userId, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return { sent, nextAvailableAt: new Date(Date.now() + EXPORT_COOLDOWN_DAYS * 86_400_000).toISOString() };
  }
}
