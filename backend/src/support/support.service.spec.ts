import { ConflictException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import { EmailService } from "../email/email.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { SupportService } from "./support.service";

async function setup() {
  const prisma: any = {
    supportTicket: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
    supportMessage: { create: jest.fn() },
  };
  prisma.$transaction = jest.fn(async (arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const email = { send: jest.fn().mockResolvedValue(true) };
  const settings = {
    get: jest.fn((k: string, d: unknown) => Promise.resolve(k === "SUPPORT_TOPICS" ? ["My account", "Feedback"] : d)),
  };
  const mod = await Test.createTestingModule({
    providers: [
      SupportService,
      { provide: PrismaService, useValue: prisma },
      { provide: EmailService, useValue: email },
      { provide: NotificationsService, useValue: { notify: jest.fn() } },
      { provide: SettingsService, useValue: settings },
      { provide: AuditService, useValue: { record: jest.fn() } },
      { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue("test") } },
    ],
  }).compile();
  return { svc: mod.get(SupportService), prisma, email };
}

const dto = { name: "Ann", email: "ann@x.com", topic: "Feedback", subject: "Hello", message: "Hi there" };

describe("SupportService", () => {
  it("rejects a topic that is not configured", async () => {
    const { svc } = await setup();
    await expect(svc.createTicket(undefined, { ...dto, topic: "Nope" })).rejects.toThrow(/topic/);
  });

  it("opens a new ticket and sends the received email when there is no open ticket", async () => {
    const { svc, prisma, email } = await setup();
    prisma.supportTicket.findFirst.mockResolvedValue(null);
    prisma.supportTicket.create.mockResolvedValue({ number: 7 });
    await expect(svc.createTicket(undefined, dto)).resolves.toEqual({ ticketNumber: 7, joined: false });
    expect(prisma.supportTicket.findFirst.mock.calls[0][0].where).toEqual({ email: "ann@x.com", state: { not: "CLOSED" } });
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: "ann@x.com" }));
  });

  it("a second message from the same email joins the open ticket as a new message", async () => {
    const { svc, prisma } = await setup();
    prisma.supportTicket.findFirst.mockResolvedValue({ id: "t1", number: 7, state: "ANSWERED" });
    await expect(svc.createTicket(undefined, dto)).resolves.toEqual({ ticketNumber: 7, joined: true });
    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
    expect(prisma.supportMessage.create.mock.calls[0][0].data).toMatchObject({ ticketId: "t1", authorType: "GUEST" });
    expect(prisma.supportTicket.update.mock.calls[0][0].data.state).toBe("OPEN");
  });

  it("auto-closes Answered tickets after the silence period", async () => {
    const { svc, prisma } = await setup();
    prisma.supportTicket.updateMany.mockResolvedValue({ count: 3 });
    await expect(svc.closeStaleAnswered()).resolves.toBe(3);
    const arg = prisma.supportTicket.updateMany.mock.calls[0][0];
    expect(arg.where.state).toBe("ANSWERED");
    const cutoff: Date = arg.where.lastActivityAt.lt;
    expect(Math.round((Date.now() - cutoff.getTime()) / 86_400_000)).toBe(14);
    expect(arg.data.state).toBe("CLOSED");
  });

  it("a closed ticket is final: a user reply gets 409", async () => {
    const { svc, prisma } = await setup();
    prisma.supportTicket.findUnique.mockResolvedValue({ id: "t1", userId: "u1", state: "CLOSED", email: "a@b.c", number: 1 });
    await expect(svc.addMessage({ id: "u1", type: "USER", email: "a@b.c", roles: [], permissions: [] }, "t1", { body: "hello" })).rejects.toBeInstanceOf(ConflictException);
  });
});
