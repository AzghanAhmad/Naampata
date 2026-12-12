import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, Optional, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, UserStatus } from "@prisma/client";
import { verifyAppleIdentityToken } from "./apple-token";
import { AuditService } from "../audit/audit.service";
import { CatalogListsService } from "../catalog/catalog-lists.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { randomUUID } from "crypto";
import { randomCode, randomToken, safeEqual, sha256 } from "../common/utils/crypto";
import type { AppConfig } from "../config/configuration";
import { EmailService } from "../email/email.service";
import { emailTemplates } from "../email/templates";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, CODE_PER_DAY, CODE_PER_HOUR, CODE_TTL_MS, DELETION_RECOVERY_DAYS, RESEND_COOLDOWN_MS, RESET_TOKEN_TTL_MS, USER_LOCK_MINUTES, USER_MAX_FAILED_LOGINS, VERIFY_TOKEN_TTL_MS } from "./auth.constants";
import { FakeChallengeError, FakeChallenges, type CodeFailure } from "./fake-challenges";
import type { ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResendVerificationDto, ResetPasswordDto } from "./dto/auth.dto";
import type { EmailCodePurpose } from "@prisma/client";
import { PasswordService } from "./password.service";
import { PrincipalService } from "./principal.service";
import { SessionService } from "./session.service";

const INVALID = "Invalid email or password.";
const GENERIC_OK = "If that email belongs to an account, we have sent instructions to it.";
/** AL 3.7 step 2: the same words whether or not the email has an account. */
const FORGOT_OK = "If that email has an account we sent a code.";
const CODE_TEXT: Record<CodeFailure, { status: HttpStatus; message: string }> = {
  CODE_INVALID: { status: HttpStatus.BAD_REQUEST, message: "That code isn't right. Check it and try again." },
  CODE_EXPIRED: { status: HttpStatus.GONE, message: "This code has expired. Tap Resend code." },
  CODE_TOO_MANY_TRIES: { status: HttpStatus.TOO_MANY_REQUESTS, message: "Too many wrong tries. Tap Resend code for a new one." },
  RATE_LIMITED: { status: HttpStatus.TOO_MANY_REQUESTS, message: "Too many attempts. Try again later." },
};
const codeError = (failure: CodeFailure) => new HttpException({ code: failure, message: CODE_TEXT[failure].message }, CODE_TEXT[failure].status);
const codeHash = (challengeId: string, code: string) => sha256(`${challengeId}:${code}`);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** AL 4.2: "h•••@gmail.com". */
export const maskEmail = (email: string) => {
  const [local, domain] = email.split("@");
  return domain ? `${local.charAt(0)}•••@${domain}` : email;
};

export interface CodeChallenge {
  challengeId: string;
  maskedEmail: string;
  delivery: "SENT" | "DELAYED";
  sends: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Challenges with no code behind them, so unknown and registered emails look the same as new ones. */
  private readonly fake = new FakeChallenges();
  /** One "someone tried to join with your email" notice per address per minute, so nobody can mail-bomb an owner. */
  private readonly noticeSentAt = new Map<string, number>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly principals: PrincipalService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppConfig, true>,
    @Optional() private readonly catalog?: CatalogListsService,
  ) {}

  private link(path: string, token: string) {
    return `${this.config.get("frontend", { infer: true }).userUrl}/${path}?token=${encodeURIComponent(token)}`;
  }

  private async sendVerification(to: string, token: string) {
    await this.email.send({ to, ...emailTemplates.verifyEmail(this.link("verify-email", token)) });
  }

  /** Country for a new account (AL 3.1 step 7): the device region hint first, then the CDN/proxy country header. Never asked, never guessed: null when neither is a known country. */
  async resolveCountry(regionHint: string | undefined, client: ClientInfoValue): Promise<string | null> {
    for (const raw of [regionHint, client.countryHeader]) {
      const code = raw?.trim().toUpperCase();
      if (!code || !/^[A-Z]{2}$/.test(code)) continue;
      try {
        const row = await this.prisma.country.findUnique({ where: { code }, select: { code: true } });
        if (row) return row.code;
      } catch {
        /* a lookup failure only means the country stays empty */
      }
    }
    return null;
  }

  private challenge(id: string, email: string, sends = 1): CodeChallenge {
    return { challengeId: id, maskedEmail: maskEmail(email), delivery: "SENT", sends };
  }

  /** Supersedes older codes of this kind and stores a hashed new one. */
  private async issueCode(db: Prisma.TransactionClient | PrismaService, userId: string, purpose: EmailCodePurpose) {
    const id = randomUUID();
    const code = randomCode(CODE_DIGITS);
    await db.emailCode.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
    await db.emailCode.create({ data: { id, purpose, userId, codeHash: codeHash(id, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) } });
    return { id, code };
  }

  /** Sends the code without waiting for the mail provider: a slow or failing provider must not change the answer (resend stays available). */
  private deliverCode(to: string, purpose: EmailCodePurpose, code: string, userId?: string) {
    const minutes = CODE_TTL_MS / 60_000;
    const run = async () => {
      let tpl;
      if (purpose === "JOIN") {
        // Sign-up mail carries the code AND a one-click confirm link (the link is the same proof of the address).
        let link: string | undefined;
        if (userId) {
          const token = randomToken();
          await this.prisma.verificationToken.updateMany({ where: { userId, purpose: "EMAIL_VERIFICATION", usedAt: null }, data: { usedAt: new Date() } });
          await this.prisma.verificationToken.create({ data: { purpose: "EMAIL_VERIFICATION", tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS) } });
          link = this.link("verify-email", token);
        }
        tpl = emailTemplates.joinCode(code, minutes, link);
      } else {
        tpl = emailTemplates.passwordResetCode(code, minutes, `${this.config.get("frontend", { infer: true }).userUrl}/forgot-password`);
      }
      await this.email.send({ to, ...tpl });
    };
    void run().catch((e: unknown) => this.logger.error(`Code email failed: ${(e as Error).message}`));
  }

  /** AL 6.1: 60 s between sends, 5 per hour and 10 per day per email and purpose. */
  private async sendAllowed(userId: string, purpose: EmailCodePurpose) {
    const now = Date.now();
    const rows = await this.prisma.emailCode.findMany({ where: { userId, purpose, createdAt: { gte: new Date(now - 86_400_000) } }, select: { createdAt: true }, orderBy: { createdAt: "desc" } });
    if (rows.length && now - rows[0].createdAt.getTime() < RESEND_COOLDOWN_MS) return { ok: false as const, sends: rows.length };
    const hour = rows.filter((r) => now - r.createdAt.getTime() < 3_600_000).length;
    return { ok: hour < CODE_PER_HOUR && rows.length < CODE_PER_DAY, sends: hour };
  }

  /** Join with an email that already has an account: the normal code screen, no usable code, a notice to the owner (AL edge cases). */
  private existingJoin(email: string): CodeChallenge {
    const last = this.noticeSentAt.get(email) ?? 0;
    if (Date.now() - last >= RESEND_COOLDOWN_MS) {
      this.noticeSentAt.set(email, Date.now());
      if (this.noticeSentAt.size > 5000) this.noticeSentAt.clear();
      const link = `${this.config.get("frontend", { infer: true }).userUrl}/login`;
      void this.email.send({ to: email, ...emailTemplates.accountExistsNotice(link) }).catch(() => undefined);
    }
    return this.challenge(this.fake.create(email), email);
  }

  /** Checks a code and burns it. Unknown ids answer exactly like wrong ones, so nothing shows which challenges exist. */
  private async consumeCode(challengeId: string, code: string, purpose: EmailCodePurpose) {
    const row = UUID.test(challengeId) ? await this.prisma.emailCode.findUnique({ where: { id: challengeId } }) : null;
    if (!row || row.purpose !== purpose) {
      try {
        this.fake.check(challengeId);
      } catch (e) {
        if (e instanceof FakeChallengeError) throw codeError(e.failure);
        throw e;
      }
    }
    const real = row!;
    if (real.usedAt || real.expiresAt <= new Date()) throw codeError("CODE_EXPIRED");
    if (real.attempts >= CODE_MAX_ATTEMPTS) throw codeError("CODE_TOO_MANY_TRIES");
    if (!safeEqual(real.codeHash, codeHash(real.id, code))) {
      const updated = await this.prisma.emailCode.update({ where: { id: real.id }, data: { attempts: { increment: 1 } }, select: { attempts: true } });
      throw codeError(updated.attempts >= CODE_MAX_ATTEMPTS ? "CODE_TOO_MANY_TRIES" : "CODE_INVALID");
    }
    const claimed = await this.prisma.emailCode.updateMany({ where: { id: real.id, usedAt: null, attempts: { lt: CODE_MAX_ATTEMPTS } }, data: { usedAt: new Date() } });
    if (claimed.count === 0) throw codeError("CODE_EXPIRED");
    return real;
  }

  /**
   * Join: creates the account (Unverified) and its code in one transaction and sends the code. The answer is the same
   * code-screen challenge for a new email and for one that is already registered (AL 3.1, AL edge cases).
   */
  async register(dto: RegisterDto, client: ClientInfoValue): Promise<CodeChallenge> {
    // The Disposable-email domains list an admin edits under Lists (TS 6.4).
    const domain = dto.email.split("@")[1]?.toLowerCase();
    if (domain && this.catalog && (await this.catalog.values("disposable-email-domains").catch(() => [] as string[])).includes(domain)) {
      throw new BadRequestException("Please use a permanent email address. Temporary email services are not accepted.");
    }
    // Hash first on every path, so a new and a registered email take about the same time.
    const passwordHash = await this.passwords.hash(dto.password);
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (existing) return this.existingJoin(dto.email);

    const countryCode = await this.resolveCountry(dto.regionHint, client);
    const lastInitial = dto.lastName.trim().charAt(0).toUpperCase();
    // A referral code is kept only when it names a real affiliate; anything else is ignored (no error for the visitor).
    const refCode = dto.referralCode?.trim();
    const referredByCode = refCode ? ((await this.prisma.affiliate.findUnique({ where: { code: refCode }, select: { code: true } }))?.code ?? null) : null;
    let issued: { id: string; code: string };
    let userId: string | undefined;
    try {
      issued = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            displayName: lastInitial ? `${dto.firstName} ${lastInitial}.` : dto.firstName,
            countryCode,
            marketingOptIn: dto.marketingOptIn,
            referredByCode,
            status: UserStatus.UNVERIFIED,
            profile: { create: {} },
            roles: { create: { role: { connect: { key: "USER" } } } },
          },
          select: { id: true },
        });
        userId = created.id;
        const code = await this.issueCode(tx, created.id, "JOIN");
        await this.audit.recordInTx(tx, {
          actorId: created.id,
          actorType: "USER",
          action: "ACCOUNT_CREATED",
          resourceType: "User",
          resourceId: created.id,
          metadata: { marketingOptIn: dto.marketingOptIn, countryCode },
          ipAddress: client.ipAddress,
          userAgent: client.userAgent,
        });
        return code;
      });
    } catch (e: unknown) {
      // Two sign-ups racing for the same address: the unique index decides, and the loser gets the neutral answer.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return this.existingJoin(dto.email);
      throw e;
    }
    this.deliverCode(dto.email, "JOIN", issued.code, userId);
    return this.challenge(issued.id, dto.email);
  }

  /** Sends a new code for a screen. Same answer for real and fake challenges; limits per AL 6.1. */
  async resendCode(challengeId: string): Promise<CodeChallenge> {
    const row = UUID.test(challengeId) ? await this.prisma.emailCode.findUnique({ where: { id: challengeId }, select: { purpose: true, userId: true, user: { select: { email: true, status: true } } } }) : null;
    const eligible = row && (row.purpose === "JOIN" ? row.user.status === "UNVERIFIED" : ["ACTIVE", "UNVERIFIED", "RESTRICTED"].includes(row.user.status));
    if (!row || !eligible) {
      try {
        const next = this.fake.resend(challengeId);
        return { challengeId: next.id, maskedEmail: maskEmail(next.email), delivery: "SENT", sends: next.sends };
      } catch (e) {
        if (e instanceof FakeChallengeError) throw codeError(e.failure);
        throw e;
      }
    }
    const allowed = await this.sendAllowed(row.userId, row.purpose);
    if (!allowed.ok) throw codeError("RATE_LIMITED");
    const issued = await this.issueCode(this.prisma, row.userId, row.purpose);
    this.deliverCode(row.user.email, row.purpose, issued.code, row.userId);
    return this.challenge(issued.id, row.user.email, allowed.sends + 1);
  }

  /** Join step 4: the right code verifies the email and signs the person in (AL 3.1 steps 4-5). */
  async verifyCode(challengeId: string, code: string, client: ClientInfoValue) {
    const row = await this.consumeCode(challengeId, code, "JOIN");
    const now = new Date();
    const user = await this.prisma.user.findUnique({ where: { id: row.userId } });
    if (!user || user.status === "SUSPENDED" || user.status === "DELETED" || user.status === "DELETION_PENDING") throw new ForbiddenException("This account cannot sign in right now.");
    const { issued, principal } = await this.prisma.$transaction(async (tx) => {
      const done = await tx.user.updateMany({ where: { id: user.id, status: "UNVERIFIED" }, data: { status: "ACTIVE", emailVerifiedAt: now } });
      if (done.count > 0) await this.audit.recordInTx(tx, { actorId: user.id, actorType: "USER", action: "EMAIL_VERIFIED", resourceType: "User", resourceId: user.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null } });
      const tokens = await this.sessions.issue({ type: "USER", id: user.id }, client, { tx });
      return { issued: tokens, principal: await this.principals.load("USER", user.id, tokens.sessionId) };
    });
    if (!principal) throw new ForbiddenException("This account cannot sign in right now.");
    const status: UserStatus = user.status === "UNVERIFIED" ? "ACTIVE" : user.status;
    return { accessToken: issued.accessToken, refreshToken: issued.refreshToken, expiresIn: issued.expiresIn, user: this.summary({ ...user, status, emailVerifiedAt: user.emailVerifiedAt ?? now }, principal), accountRestored: false };
  }

  private async recordAttempt(email: string, success: boolean, client: ClientInfoValue) {
    try {
      await this.prisma.loginAttempt.create({ data: { email, subjectType: "USER", success, ipAddress: client.ipAddress, userAgent: client.userAgent?.slice(0, 300) } });
    } catch {
      /* attempt logging is best effort */
    }
  }

  private summary(
    user: { id: string; email: string; firstName: string; lastName: string; displayName: string; status: UserStatus; emailVerifiedAt: Date | null },
    principal: Principal,
  ) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      displayName: user.displayName,
      status: user.status,
      emailVerified: !!user.emailVerifiedAt,
      roles: principal.roles,
      permissions: principal.permissions,
      businessId: principal.businessId ?? null,
    };
  }

  private async recentlyLockedOut(email: string, now: Date) {
    try {
      const failures = await this.prisma.loginAttempt.count({ where: { email, subjectType: "USER", success: false, createdAt: { gte: new Date(now.getTime() - USER_LOCK_MINUTES * 60_000) } } });
      return failures >= USER_MAX_FAILED_LOGINS;
    } catch {
      return false;
    }
  }

  async login(dto: LoginDto, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const now = new Date();

    if (!user || !user.passwordHash || user.status === "DELETED") {
      await this.passwords.verifyDummy(dto.password);
      // AL 6.2: the lock message shows for unknown emails too, so it cannot be used to find out who is registered.
      if (await this.recentlyLockedOut(dto.email, now)) throw new HttpException({ code: "ACCOUNT_LOCKED", message: "Too many attempts. Try again later." }, HttpStatus.TOO_MANY_REQUESTS);
      await this.recordAttempt(dto.email, false, client);
      throw new UnauthorizedException(INVALID);
    }
    if (user.lockedUntil && user.lockedUntil > now) {
      await this.recordAttempt(dto.email, false, client);
      throw new HttpException({ code: "ACCOUNT_LOCKED", message: "Too many attempts. Try again later." }, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) {
      const failed = user.failedLoginCount + 1;
      const lock = failed >= USER_MAX_FAILED_LOGINS;
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: lock ? 0 : failed, lockedUntil: lock ? new Date(now.getTime() + USER_LOCK_MINUTES * 60_000) : undefined } });
      await this.recordAttempt(dto.email, false, client);
      throw new UnauthorizedException(INVALID);
    }

    // Password is right: now the account state decides.
    let restored = false;
    if (user.status === "SUSPENDED") {
      await this.recordAttempt(dto.email, false, client);
      throw new ForbiddenException("This account is suspended. Contact support if you think this is a mistake.");
    }
    if (user.status === "DELETION_PENDING") {
      const deadline = user.deletionRequestedAt ? user.deletionRequestedAt.getTime() + DELETION_RECOVERY_DAYS * 86_400_000 : 0;
      if (!user.deletionRequestedAt || deadline <= now.getTime()) {
        await this.recordAttempt(dto.email, false, client);
        throw new UnauthorizedException(INVALID); // recovery window over: the account is as good as gone
      }
      restored = true; // a fresh password sign-in inside the window recovers the account (AL 3.11)
    }
    const nextStatus: UserStatus = restored ? (user.emailVerifiedAt ? "ACTIVE" : "UNVERIFIED") : user.status;

    const { issued, principal } = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now, status: nextStatus, ...(restored ? { deletionRequestedAt: null } : {}) } });
      await tx.loginAttempt.create({ data: { email: dto.email, subjectType: "USER", success: true, ipAddress: client.ipAddress, userAgent: client.userAgent?.slice(0, 300) } });
      if (restored) {
        await this.audit.recordInTx(tx, { actorId: user.id, actorType: "USER", action: "ACCOUNT_DELETION_CANCELLED", resourceType: "User", resourceId: user.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
      }
      const tokens = await this.sessions.issue({ type: "USER", id: user.id }, client, { tx });
      return { issued: tokens, principal: await this.principals.load("USER", user.id, tokens.sessionId) };
    });
    if (!principal) throw new ForbiddenException("This account cannot sign in right now.");

    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
      user: this.summary({ ...user, status: nextStatus }, principal),
      accountRestored: restored,
    };
  }

  /** Checks a Google ID token with Google and returns its verified claims. */
  private async verifyGoogleCredential(credential: string) {
    const clientId = this.config.get("google", { infer: true }).clientId;
    if (!clientId) throw new HttpException({ code: "GOOGLE_NOT_CONFIGURED", message: "Google sign-in is not available right now." }, HttpStatus.SERVICE_UNAVAILABLE);
    let info: { aud?: string; iss?: string; email?: string; email_verified?: string | boolean; given_name?: string; family_name?: string; name?: string; exp?: string };
    try {
      const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`tokeninfo ${res.status}`);
      info = (await res.json()) as typeof info;
    } catch {
      throw new UnauthorizedException("Google sign-in failed. Try again.");
    }
    const issuerOk = info.iss === "https://accounts.google.com" || info.iss === "accounts.google.com";
    const verified = info.email_verified === true || info.email_verified === "true";
    if (info.aud !== clientId || !issuerOk || !verified || !info.email || Number(info.exp ?? 0) * 1000 < Date.now()) {
      throw new UnauthorizedException("Google sign-in failed. Try again.");
    }
    return info as typeof info & { email: string };
  }

  /** Google sign-in: the ID token is checked with Google, the address must be verified by Google, then the account is found or created. */
  async loginWithGoogle(credential: string, client: ClientInfoValue, regionHint?: string) {
    const info = await this.verifyGoogleCredential(credential);
    return this.signInVerified(info.email, { given: info.given_name, family: info.family_name, full: info.name }, "google", client, regionHint);
  }

  /** Settings > Add Google: links the signed-in account to a Google account with the same verified email (sign-in finds accounts by email). */
  async linkGoogle(userId: string, credential: string, client: ClientInfoValue) {
    const info = await this.verifyGoogleCredential(credential);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, googleLinkedAt: true } });
    if (!user) throw new UnauthorizedException("Please sign in again.");
    if (info.email.trim().toLowerCase() !== user.email.toLowerCase()) {
      throw new ConflictException(`That Google account uses a different email. Choose the Google account for ${maskEmail(user.email)}.`);
    }
    if (!user.googleLinkedAt) {
      await this.prisma.user.update({ where: { id: userId }, data: { googleLinkedAt: new Date() } });
      await this.audit.record({ actorId: userId, actorType: "USER", action: "SIGN_IN_METHOD_ADDED", resourceType: "User", resourceId: userId, metadata: { provider: "google" }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    }
    return { message: "Google sign-in was added to your account." };
  }

  /** Apple sign-in: the identity token is verified against Apple's published keys, then the account is found or created. Apple sends the name only the first time, so the screen passes it along. */
  async loginWithApple(identityToken: string, names: { firstName?: string; lastName?: string }, client: ClientInfoValue, regionHint?: string) {
    const clientId = this.config.get("apple", { infer: true }).clientId;
    if (!clientId) throw new HttpException({ code: "APPLE_NOT_CONFIGURED", message: "Apple sign-in is not available right now." }, HttpStatus.SERVICE_UNAVAILABLE);
    let claims;
    try {
      claims = await verifyAppleIdentityToken(identityToken, clientId);
    } catch {
      throw new UnauthorizedException("Apple sign-in failed. Try again.");
    }
    return this.signInVerified(claims.email, { given: names.firstName, family: names.lastName }, "apple", client, regionHint);
  }

  /** Shared by Google and Apple: the provider has verified this address, so the account is found or created and a session issued. */
  private async signInVerified(rawEmail: string, names: { given?: string; family?: string; full?: string }, provider: "google" | "apple", client: ClientInfoValue, regionHint?: string) {
    const label = provider === "google" ? "Google" : "Apple";
    const email = rawEmail.trim().toLowerCase();
    const now = new Date();
    let user = await this.prisma.user.findUnique({ where: { email } });
    if (user && (user.status === "DELETED" || user.status === "DELETION_PENDING")) throw new UnauthorizedException(`This account cannot sign in with ${label} right now.`);
    if (user && user.status === "SUSPENDED") throw new ForbiddenException("This account is suspended. Contact support if you think this is a mistake.");

    if (!user) {
      const first = (names.given?.trim() || names.full?.split(" ")[0] || email.split("@")[0]).slice(0, 60);
      const last = (names.family?.trim() || names.full?.split(" ").slice(1).join(" ") || "").slice(0, 60);
      const initial = last.charAt(0).toUpperCase();
      const countryCode = await this.resolveCountry(regionHint, client);
      user = await this.prisma.user.create({
        data: {
          email,
          countryCode,
          firstName: first,
          lastName: last,
          displayName: initial ? `${first} ${initial}.` : first,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
          profile: { create: {} },
          roles: { create: { role: { connect: { key: "USER" } } } },
        },
      });
      await this.audit.record({ actorId: user.id, actorType: "USER", action: "ACCOUNT_CREATED", resourceType: "User", resourceId: user.id, metadata: { provider, countryCode }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    } else if (!user.emailVerifiedAt) {
      // The provider has verified this address, so the account's email is confirmed too.
      user = await this.prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: now, status: UserStatus.ACTIVE } });
    }
    const account = user;
    const { issued, principal } = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: account.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now, ...(provider === "google" ? { googleLinkedAt: account.googleLinkedAt ?? now } : { appleLinkedAt: account.appleLinkedAt ?? now }) } });
      await tx.loginAttempt.create({ data: { email, subjectType: "USER", success: true, ipAddress: client.ipAddress, userAgent: client.userAgent?.slice(0, 300) } });
      const tokens = await this.sessions.issue({ type: "USER", id: account.id }, client, { tx });
      return { issued: tokens, principal: await this.principals.load("USER", account.id, tokens.sessionId) };
    });
    if (!principal) throw new ForbiddenException("This account cannot sign in right now.");
    return { accessToken: issued.accessToken, refreshToken: issued.refreshToken, expiresIn: issued.expiresIn, user: this.summary(account, principal), accountRestored: false };
  }

  async refresh(refreshToken: string, client: ClientInfoValue) {
    const { accessToken, refreshToken: next, expiresIn } = await this.sessions.rotate(refreshToken, "USER", client);
    return { accessToken, refreshToken: next, expiresIn };
  }

  async logout(principal: Principal) {
    if (principal.sessionId) await this.sessions.revoke(principal.sessionId);
    return { message: "Signed out." };
  }

  async logoutAll(principal: Principal, client: ClientInfoValue) {
    await this.sessions.revokeAll({ type: "USER", id: principal.id });
    await this.audit.record({ actorId: principal.id, actorType: "USER", action: "SESSIONS_ENDED_ALL", resourceType: "User", resourceId: principal.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return { message: "Signed out everywhere." };
  }

  /**
   * AL 3.7 / AL 4.4: Forgot password sends a 6-digit code. The answer is always the same code-screen challenge, whether or not
   * the email has an account (and when a limit stops a new code, the screen keeps the one already sent).
   */
  async forgotPassword(dto: ForgotPasswordDto, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true, email: true, status: true } });
    if (!user || !(user.status === "ACTIVE" || user.status === "UNVERIFIED" || user.status === "RESTRICTED")) {
      return { message: FORGOT_OK, ...this.challenge(this.fake.create(dto.email), dto.email) };
    }
    const allowed = await this.sendAllowed(user.id, "RESET_PASSWORD");
    if (!allowed.ok) {
      const latest = await this.prisma.emailCode.findFirst({ where: { userId: user.id, purpose: "RESET_PASSWORD", usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true } });
      return { message: FORGOT_OK, ...this.challenge(latest?.id ?? this.fake.create(dto.email), dto.email, allowed.sends) };
    }
    const issued = await this.issueCode(this.prisma, user.id, "RESET_PASSWORD");
    await this.audit.record({ actorId: user.id, actorType: "USER", action: "PASSWORD_RESET_REQUESTED", resourceType: "User", resourceId: user.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    this.deliverCode(user.email, "RESET_PASSWORD", issued.code);
    return { message: FORGOT_OK, ...this.challenge(issued.id, user.email, allowed.sends + 1) };
  }

  /** The right reset code hands out a short-lived, single-use ticket for the new-password step (AL 3.7 step 3). */
  async verifyResetCode(challengeId: string, code: string) {
    const row = await this.consumeCode(challengeId, code, "RESET_PASSWORD");
    const token = randomToken();
    await this.prisma.$transaction([
      this.prisma.verificationToken.updateMany({ where: { userId: row.userId, purpose: "PASSWORD_RESET", usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.verificationToken.create({ data: { purpose: "PASSWORD_RESET", tokenHash: sha256(token), userId: row.userId, expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) } }),
    ]);
    return { resetToken: token };
  }

  async resetPassword(dto: ResetPasswordDto, client: ClientInfoValue) {
    const record = await this.prisma.verificationToken.findUnique({ where: { tokenHash: sha256(dto.token) } });
    const bad = () => new HttpException({ code: "CODE_EXPIRED", message: "This reset has expired. Start again from Forgot password." }, HttpStatus.GONE);
    if (!record || record.purpose !== "PASSWORD_RESET" || !record.userId || record.usedAt || record.expiresAt <= new Date()) throw bad();

    const userId = record.userId;
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count === 0) throw bad(); // single use, even under a race
      await tx.user.update({ where: { id: userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
      // The code went to this inbox, so an Unverified account is verified by it too.
      await tx.user.updateMany({ where: { id: userId, status: "UNVERIFIED" }, data: { status: "ACTIVE", emailVerifiedAt: new Date() } });
      await this.sessions.revokeAll({ type: "USER", id: userId }, undefined, tx);
      await this.audit.recordInTx(tx, { actorId: userId, actorType: "USER", action: "PASSWORD_RESET", resourceType: "User", resourceId: userId, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    await this.notifications.notify(userId, { category: "SECURITY", title: "Password changed", body: "Your password was reset and you were signed out everywhere." });
    const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (owner) void this.email.send({ to: owner.email, ...emailTemplates.passwordChanged() }).catch(() => undefined);
    return { message: "Password updated. Sign in with your new password." };
  }

  async changePassword(principal: Principal, dto: ChangePasswordDto, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { id: principal.id }, select: { id: true, passwordHash: true } });
    if (!user) throw new UnauthorizedException();
    if (!user.passwordHash) throw new BadRequestException("This account has no password yet. Use the reset link instead.");
    if (!(await this.passwords.verify(user.passwordHash, dto.currentPassword))) throw new BadRequestException("Wrong password.");
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException("Choose a password you have not used just now.");

    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await this.sessions.revokeAll({ type: "USER", id: user.id }, principal.sessionId, tx); // every other device; this one stays (AL 3.8)
      await this.audit.recordInTx(tx, { actorId: user.id, actorType: "USER", action: "PASSWORD_CHANGED", resourceType: "User", resourceId: user.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    await this.notifications.notify(user.id, { category: "SECURITY", title: "Password changed", body: "Your password was changed. Other devices were signed out." });
    return { message: "Password changed. Other devices were signed out." };
  }

  async verifyEmail(token: string, client: ClientInfoValue) {
    const record = await this.prisma.verificationToken.findUnique({ where: { tokenHash: sha256(token) } });
    const bad = () => new BadRequestException("This link is invalid or has expired. Ask for a new one.");
    if (!record || record.purpose !== "EMAIL_VERIFICATION" || !record.userId || record.usedAt || record.expiresAt <= new Date()) throw bad();

    const userId = record.userId;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count === 0) throw bad();
      const done = await tx.user.updateMany({ where: { id: userId, status: "UNVERIFIED" }, data: { status: "ACTIVE", emailVerifiedAt: new Date() } });
      if (done.count > 0) {
        // First proof of the address ends every other session, so a stranger who joined with it is signed out (AL 3.1).
        await this.sessions.revokeAll({ type: "USER", id: userId }, undefined, tx);
        await this.audit.recordInTx(tx, { actorId: userId, actorType: "USER", action: "EMAIL_VERIFIED", resourceType: "User", resourceId: userId, ipAddress: client.ipAddress, userAgent: client.userAgent });
      } else {
        await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null, status: { in: ["ACTIVE", "RESTRICTED"] } }, data: { emailVerifiedAt: new Date() } });
      }
    });
    return { message: "Email confirmed." };
  }

  async resendVerification(dto: ResendVerificationDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true, email: true, status: true } });
    if (user && user.status === "UNVERIFIED") {
      const last = await this.prisma.verificationToken.findFirst({ where: { userId: user.id, purpose: "EMAIL_VERIFICATION" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      if (!last || Date.now() - last.createdAt.getTime() >= RESEND_COOLDOWN_MS) {
        const token = randomToken();
        await this.prisma.$transaction([
          this.prisma.verificationToken.updateMany({ where: { userId: user.id, purpose: "EMAIL_VERIFICATION", usedAt: null }, data: { usedAt: new Date() } }),
          this.prisma.verificationToken.create({ data: { purpose: "EMAIL_VERIFICATION", tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS) } }),
        ]);
        await this.sendVerification(user.email, token);
      }
    }
    return { message: GENERIC_OK };
  }
}
