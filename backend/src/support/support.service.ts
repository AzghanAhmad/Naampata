import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, TicketState } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { AppConfig } from "../config/configuration";
import type { Principal } from "../common/interfaces/principal";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { EmailService } from "../email/email.service";
import { emailTemplates } from "../email/templates";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AddMessageDto, CreateTicketDto, ListTicketsQueryDto, UpdateTicketDto } from "./dto/support.dto";
import { assertTicketTransition, DEFAULT_SUPPORT_TOPICS } from "./support-transitions";

const DAY_MS = 86_400_000;
const IMAGE_MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

const imageMime = (url: string): string | null => {
  const ext = /\.([a-z0-9]+)(?:\?.*)?$/i.exec(url.split("#")[0])?.[1]?.toLowerCase();
  return ext ? (IMAGE_MIME[ext] ?? null) : null;
};

@Injectable()
export class SupportService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SupportService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit() {
    if (this.config.get("nodeEnv", { infer: true }) === "test") return;
    this.timer = setInterval(() => {
      this.closeStaleAnswered().catch((e: Error) => this.logger.error(`Auto-close failed: ${e.message}`));
    }, 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Closes Answered tickets after SUPPORT_AUTO_CLOSE_DAYS of silence (AP 4.14). Returns how many were closed. */
  async closeStaleAnswered(): Promise<number> {
    const days = await this.settings.get<number>("SUPPORT_AUTO_CLOSE_DAYS", 14);
    const now = new Date();
    const res = await this.prisma.supportTicket.updateMany({
      where: { state: TicketState.ANSWERED, lastActivityAt: { lt: new Date(now.getTime() - days * DAY_MS) } },
      data: { state: TicketState.CLOSED, closedAt: now },
    });
    return res.count;
  }

  /** Guest or user. One open ticket per email: a second message joins it. A closed ticket is final, so the next message opens a new one. */
  async createTicket(principal: Principal | undefined, dto: CreateTicketDto) {
    const topics = await this.settings.get<string[]>("SUPPORT_TOPICS", DEFAULT_SUPPORT_TOPICS);
    if (!topics.includes(dto.topic)) throw new BadRequestException("Choose a topic from the list.");
    const user = principal?.type === "USER" ? principal : undefined;
    const email = (user ? user.email : dto.email).trim().toLowerCase();
    const userId = user?.id ?? null;
    const authorType = user ? "USER" : "GUEST";

    const open = await this.prisma.supportTicket.findFirst({ where: { email, state: { not: TicketState.CLOSED } }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, state: true } });
    if (open) {
      await this.prisma.$transaction([
        this.prisma.supportMessage.create({ data: { ticketId: open.id, authorType, authorId: userId, body: dto.message.trim() } }),
        this.prisma.supportTicket.update({ where: { id: open.id }, data: { lastActivityAt: new Date(), state: TicketState.OPEN } }),
      ]);
      void this.email.send({ to: email, ...emailTemplates.supportReceived(open.number) });
      this.notifySupport(open.number, email, dto.subject, dto.message.trim(), true);
      return { ticketNumber: open.number, joined: true };
    }
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        name: dto.name.trim(),
        email,
        topic: dto.topic,
        subject: dto.subject.trim(),
        messages: { create: { authorType, authorId: userId, body: dto.message.trim() } },
      },
      select: { number: true },
    });
    void this.email.send({ to: email, ...emailTemplates.supportReceived(ticket.number) });
    this.notifySupport(ticket.number, email, dto.subject.trim(), dto.message.trim(), false);
    return { ticketNumber: ticket.number, joined: false };
  }

  /** Heads-up to the SUPPORT_EMAIL inbox, when one is configured. Never delays or fails the request. */
  private notifySupport(ticketNumber: number, from: string, subject: string, message: string, joined: boolean) {
    const to = this.config.get("support", { infer: true })?.email;
    if (typeof to === "string" && to.includes("@")) void this.email.send({ to, ...emailTemplates.supportInbox(ticketNumber, from, subject, message, joined) });
  }

  private requireAdmin(principal: Principal, permission: string) {
    if (!principal.permissions.includes(permission)) throw new ForbiddenException("You do not have permission to do this.");
  }

  async list(principal: Principal, query: ListTicketsQueryDto) {
    const isAdmin = principal.type === "ADMIN";
    if (isAdmin) this.requireAdmin(principal, "support.read");
    const search = isAdmin ? query.search?.trim() : undefined;
    const where: Prisma.SupportTicketWhereInput = {
      userId: isAdmin ? undefined : principal.id,
      state: query.state,
      topic: query.topic,
      OR: search
        ? [
            { subject: { contains: search, mode: "insensitive" } },
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            ...(/^\d{1,9}$/.test(search) ? [{ number: Number(search) }] : []),
          ]
        : undefined,
    };
    const orderBy: Prisma.SupportTicketOrderByWithRelationInput | Prisma.SupportTicketOrderByWithRelationInput[] = query.sortBy
      ? orderByOf(query, ["lastActivityAt", "createdAt", "number", "state"] as const, "lastActivityAt")
      : isAdmin
        ? [{ state: "asc" }, { lastActivityAt: "asc" }]
        : { lastActivityAt: "desc" };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        orderBy,
        select: {
          id: true,
          number: true,
          name: isAdmin,
          email: isAdmin,
          topic: true,
          subject: true,
          state: true,
          assignedAdminId: true,
          lastActivityAt: true,
          createdAt: true,
          _count: { select: { messages: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return paginated(rows.map(({ _count, ...t }) => ({ ...t, messageCount: _count.messages })), total, query);
  }

  async get(id: string, principal: Principal) {
    const isAdmin = principal.type === "ADMIN";
    if (isAdmin) this.requireAdmin(principal, "support.read");
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: "asc" }, include: { attachments: { select: { id: true, url: true, mimeType: true } } } },
        assignedAdmin: { select: { id: true, name: true } },
        // Support agents see account details only through the ticket, read-only.
        user: isAdmin ? { select: { id: true, displayName: true, email: true, status: true, countryCode: true, createdAt: true } } : false,
      },
    });
    if (!ticket || (!isAdmin && ticket.userId !== principal.id)) throw new NotFoundException("Ticket not found.");
    return ticket;
  }

  async addMessage(principal: Principal, id: string, dto: AddMessageDto) {
    const isAdmin = principal.type === "ADMIN";
    if (isAdmin) this.requireAdmin(principal, "support.reply");
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket || (!isAdmin && ticket.userId !== principal.id)) throw new NotFoundException("Ticket not found.");
    const body = dto.body.trim();
    if (!body) throw new BadRequestException("Write a message.");

    if (!isAdmin) {
      if (body.length > 2000) throw new BadRequestException("A message can have up to 2000 characters.");
      if (dto.attachmentUrls?.length) throw new BadRequestException("Only support agents can attach images.");
      if (ticket.state === TicketState.CLOSED) assertTicketTransition(ticket.state, TicketState.OPEN);
      return this.prisma.$transaction(async (tx) => {
        const msg = await tx.supportMessage.create({ data: { ticketId: id, authorType: "USER", authorId: principal.id, body } });
        await tx.supportTicket.update({ where: { id }, data: { state: TicketState.OPEN, lastActivityAt: new Date() } });
        return msg;
      });
    }

    if (ticket.state === TicketState.CLOSED) assertTicketTransition(ticket.state, TicketState.ANSWERED);
    const attachments = (dto.attachmentUrls ?? []).map((url) => {
      const mimeType = imageMime(url);
      if (!mimeType) throw new BadRequestException("Attachments must be image links (jpg, png, webp or gif).");
      return { url, mimeType, sizeBytes: 0 };
    });
    const msg = await this.prisma.$transaction(async (tx) => {
      const created = await tx.supportMessage.create({
        data: { ticketId: id, authorType: "ADMIN", authorId: principal.id, body, attachments: attachments.length ? { create: attachments } : undefined },
        include: { attachments: { select: { id: true, url: true, mimeType: true } } },
      });
      await tx.supportTicket.update({ where: { id }, data: { state: TicketState.ANSWERED, assignedAdminId: ticket.assignedAdminId ?? principal.id, lastActivityAt: new Date() } });
      return created;
    });
    const links = attachments.length ? `\n\nAttachments:\n${attachments.map((a) => a.url).join("\n")}` : "";
    void this.email.send({ to: ticket.email, ...emailTemplates.supportReply(ticket.number, body + links) });
    if (ticket.userId) {
      void this.notifications.notify(ticket.userId, { category: "SUPPORT", title: `Reply to ticket #${ticket.number}`, body: body.slice(0, 120), href: `/support/${id}` }).catch(() => undefined);
    }
    return msg;
  }

  /** Close or assign. The topic can never be edited. */
  async update(admin: Principal, id: string, dto: UpdateTicketDto) {
    if (dto.state === undefined && dto.assignedAdminId === undefined) throw new BadRequestException("Nothing to change.");
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException("Ticket not found.");
    if (dto.state) assertTicketTransition(ticket.state, TicketState.CLOSED);
    if (dto.assignedAdminId) {
      const a = await this.prisma.adminUser.findFirst({ where: { id: dto.assignedAdminId, status: "ACTIVE" }, select: { id: true } });
      if (!a) throw new BadRequestException("That admin cannot be assigned.");
    }
    if (dto.assignedAdminId !== undefined && ticket.state === TicketState.CLOSED) throw new ConflictException("This ticket is closed. Start a new one.");
    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(dto.state ? { state: TicketState.CLOSED, closedAt: new Date() } : {}),
        ...(dto.assignedAdminId !== undefined ? { assignedAdminId: dto.assignedAdminId } : {}),
      },
      select: { id: true, number: true, state: true, assignedAdminId: true, closedAt: true },
    });
    await this.audit.record({
      actorId: admin.id,
      actorType: "ADMIN",
      roleUsed: admin.roles[0] ?? null,
      action: dto.state ? "SUPPORT_TICKET_CLOSED" : "SUPPORT_TICKET_ASSIGNED",
      resourceType: "SUPPORT_TICKET",
      resourceId: id,
      oldValue: { state: ticket.state, assignedAdminId: ticket.assignedAdminId },
      newValue: { state: updated.state, assignedAdminId: updated.assignedAdminId },
    });
    return updated;
  }
}
