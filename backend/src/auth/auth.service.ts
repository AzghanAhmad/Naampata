import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Optional, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, UserStatus } from "@prisma/client";
import { verifyAppleIdentityToken } from "./apple-token";
import { AuditService } from "../audit/audit.service";
import { CatalogListsService } from "../catalog/catalog-lists.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { randomToken, sha256 } from "../common/utils/crypto";
import type { AppConfig } from "../config/configuration";
import { EmailService } from "../email/email.service";
import { emailTemplates } from "../email/templates";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { DELETION_RECOVERY_DAYS, RESEND_COOLDOWN_MS, RESET_TOKEN_TTL_MS, USER_LOCK_MINUTES, USER_MAX_FAILED_LOGINS, VERIFY_TOKEN_TTL_MS } from "./auth.constants";
import type { ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResendVerificationDto, ResetPasswordDto } from "./dto/auth.dto";
import { PasswordService } from "./password.service";
import { PrincipalService } from "./principal.service";
import { SessionService } from "./session.service";

const INVALID = "Invalid email or password.";
const GENERIC_OK = "If that email belongs to an account, we have sent instructions to it.";

@Injectable()
export class AuthService {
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

  async register(dto: RegisterDto, client: ClientInfoValue) {
    // The Disposable-email domains list an admin edits under Lists (TS 6.4).
    const domain = dto.email.split("@")[1]?.toLowerCase();
    if (domain && this.catalog && (await this.catalog.values("disposable-email-domains").catch(() => [] as string[])).includes(domain)) {
      throw new BadRequestException("Please use a permanent email address. Temporary email services are not accepted.");
    }
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (existing) throw new ConflictException("An account with this email already exists.");

    const passwordHash = await this.passwords.hash(dto.password);
    const token = randomToken();
    const lastInitial = dto.lastName.trim().charAt(0).toUpperCase();
    const user = await this.prisma
      .$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            displayName: lastInitial ? `${dto.firstName} ${lastInitial}.` : dto.firstName,
            marketingOptIn: dto.marketingOptIn,
            status: UserStatus.UNVERIFIED,
            profile: { create: {} },
            roles: { create: { role: { connect: { key: "USER" } } } },
          },
          select: { id: true, email: true, status: true },
        });
        await tx.verificationToken.create({ data: { purpose: "EMAIL_VERIFICATION", tokenHash: sha256(token), userId: created.id, expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS) } });
        await this.audit.recordInTx(tx, {
          actorId: created.id,
          actorType: "USER",
          action: "ACCOUNT_CREATED",
          resourceType: "User",
          resourceId: created.id,
          metadata: { marketingOptIn: dto.marketingOptIn },
          ipAddress: client.ipAddress,
          userAgent: client.userAgent,
        });
        return created;
      })
      .catch((e: unknown) => {
        // Two sign-ups racing for the same address: the unique index decides.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ConflictException("An account with this email already exists.");
        throw e;
      });

    await this.sendVerification(user.email, token);
    return { id: user.id, email: user.email, status: user.status, message: "Account created. Check your email to confirm your address." };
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

  async login(dto: LoginDto, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const now = new Date();

    if (!user || !user.passwordHash || user.status === "DELETED") {
      await this.passwords.verifyDummy(dto.password);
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

  /** Google sign-in: the ID token is checked with Google, the address must be verified by Google, then the account is found or created. */
  async loginWithGoogle(credential: string, client: ClientInfoValue) {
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
    return this.signInVerified(info.email, { given: info.given_name, family: info.family_name, full: info.name }, "google", client);
  }

  /** Apple sign-in: the identity token is verified against Apple's published keys, then the account is found or created. Apple sends the name only the first time, so the screen passes it along. */
  async loginWithApple(identityToken: string, names: { firstName?: string; lastName?: string }, client: ClientInfoValue) {
    const clientId = this.config.get("apple", { infer: true }).clientId;
    if (!clientId) throw new HttpException({ code: "APPLE_NOT_CONFIGURED", message: "Apple sign-in is not available right now." }, HttpStatus.SERVICE_UNAVAILABLE);
    let claims;
    try {
      claims = await verifyAppleIdentityToken(identityToken, clientId);
    } catch {
      throw new UnauthorizedException("Apple sign-in failed. Try again.");
    }
    return this.signInVerified(claims.email, { given: names.firstName, family: names.lastName }, "apple", client);
  }

  /** Shared by Google and Apple: the provider has verified this address, so the account is found or created and a session issued. */
  private async signInVerified(rawEmail: string, names: { given?: string; family?: string; full?: string }, provider: "google" | "apple", client: ClientInfoValue) {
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
      user = await this.prisma.user.create({
        data: {
          email,
          firstName: first,
          lastName: last,
          displayName: initial ? `${first} ${initial}.` : first,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
          profile: { create: {} },
          roles: { create: { role: { connect: { key: "USER" } } } },
        },
      });
      await this.audit.record({ actorId: user.id, actorType: "USER", action: "ACCOUNT_CREATED", resourceType: "User", resourceId: user.id, metadata: { provider }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    } else if (!user.emailVerifiedAt) {
      // The provider has verified this address, so the account's email is confirmed too.
      user = await this.prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: now, status: UserStatus.ACTIVE } });
    }
    const account = user;
    const { issued, principal } = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: account.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now } });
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

  async forgotPassword(dto: ForgotPasswordDto, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true, email: true, status: true, passwordHash: true } });
    if (user && user.passwordHash && (user.status === "ACTIVE" || user.status === "UNVERIFIED" || user.status === "RESTRICTED")) {
      const token = randomToken();
      await this.prisma.$transaction([
        this.prisma.verificationToken.updateMany({ where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null }, data: { usedAt: new Date() } }),
        this.prisma.verificationToken.create({ data: { purpose: "PASSWORD_RESET", tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) } }),
      ]);
      await this.audit.record({ actorId: user.id, actorType: "USER", action: "PASSWORD_RESET_REQUESTED", resourceType: "User", resourceId: user.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
      await this.email.send({ to: user.email, ...emailTemplates.passwordReset(this.link("reset-password", token)) });
    }
    return { message: GENERIC_OK };
  }

  async resetPassword(dto: ResetPasswordDto, client: ClientInfoValue) {
    const record = await this.prisma.verificationToken.findUnique({ where: { tokenHash: sha256(dto.token) } });
    const bad = () => new BadRequestException("This link is invalid or has expired. Ask for a new one.");
    if (!record || record.purpose !== "PASSWORD_RESET" || !record.userId || record.usedAt || record.expiresAt <= new Date()) throw bad();

    const userId = record.userId;
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count === 0) throw bad(); // single use, even under a race
      await tx.user.update({ where: { id: userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
      await this.sessions.revokeAll({ type: "USER", id: userId }, undefined, tx);
      await this.audit.recordInTx(tx, { actorId: userId, actorType: "USER", action: "PASSWORD_RESET", resourceType: "User", resourceId: userId, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    await this.notifications.notify(userId, { category: "SECURITY", title: "Password changed", body: "Your password was reset and you were signed out everywhere." });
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
