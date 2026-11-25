import { BadRequestException, ConflictException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { foreignLinks } from "./marketing-rules";
import { MarketingService } from "./marketing.service";
import { signUnsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe-token";

const admin = { id: "a1", type: "ADMIN" as const, email: "boss@naampata.com", roles: ["SUPER_ADMIN"], permissions: ["marketing.manage"] };
const now = Date.now();

const campaign = (over: object = {}) => ({
  id: "c1",
  subject: "News",
  body: "Read more at https://naampata.com/news",
  audience: "ALL_OPTED_IN",
  audienceCountries: [],
  status: "TESTED",
  lastEditedAt: new Date(now - 60_000),
  testSentAt: new Date(now - 30_000),
  ...over,
});

async function setup() {
  const prisma: any = {
    marketingCampaign: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn() },
    user: { count: jest.fn().mockResolvedValue(10), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    platformSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    adminUser: { findMany: jest.fn().mockResolvedValue([{ id: "a2" }]) },
  };
  prisma.$transaction = jest.fn(async (arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const email = { send: jest.fn().mockResolvedValue(true) };
  const settings = { get: jest.fn((_k: string, d: unknown) => Promise.resolve(d)) };
  const config = { get: jest.fn((k: string) => (k === "jwt" ? { accessSecret: "s3cret-s3cret" } : { userUrl: "https://app.test" })) };
  const mod = await Test.createTestingModule({
    providers: [
      MarketingService,
      { provide: PrismaService, useValue: prisma },
      { provide: AuditService, useValue: audit },
      { provide: EmailService, useValue: email },
      { provide: SettingsService, useValue: settings },
      { provide: ConfigService, useValue: config },
    ],
  }).compile();
  const svc = mod.get(MarketingService);
  jest.spyOn(svc, "deliver").mockResolvedValue({ sent: 0, failed: 0, stopped: false });
  return { svc, prisma, audit, email };
}

const confirm = { confirm: true, expectedRecipients: 10 };

describe("MarketingService.send", () => {
  it("is blocked until a test was sent since the last edit", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign({ status: "DRAFT", testSentAt: null }));
    await expect(svc.send(admin, "c1", confirm)).rejects.toThrow(/test/i);
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign({ testSentAt: new Date(now - 120_000) }));
    await expect(svc.send(admin, "c1", confirm)).rejects.toBeInstanceOf(ConflictException);
  });

  it("is refused while marketing is paused", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign());
    prisma.platformSetting.findUnique.mockResolvedValue({ key: "marketing.paused", value: true });
    await expect(svc.send(admin, "c1", confirm)).rejects.toThrow("Marketing email is paused. Restart it first.");
  });

  it("is refused when nobody has said yes", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign());
    prisma.user.count.mockResolvedValue(0);
    await expect(svc.send(admin, "c1", { confirm: true, expectedRecipients: 0 })).rejects.toThrow("Nobody in this group has said yes to marketing email.");
  });

  it("is refused when the text links outside https://naampata.com", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign({ body: "Visit https://naampata.com.evil.example/win" }));
    await expect(svc.send(admin, "c1", confirm)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses when the audience changed since the panel showed the number", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign());
    await expect(svc.send(admin, "c1", { confirm: true, expectedRecipients: 9 })).rejects.toBeInstanceOf(ConflictException);
  });

  it("starts sending a Tested email and audits the sender plus every other Super Admin", async () => {
    const { svc, prisma, audit } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign());
    await expect(svc.send(admin, "c1", confirm)).resolves.toEqual({ id: "c1", status: "SENDING", recipients: 10 });
    expect(audit.recordInTx).toHaveBeenCalledTimes(2);
    expect(audit.recordInTx.mock.calls[1][1]).toMatchObject({ action: "MARKETING_EMAIL_SENT_NOTICE", metadata: { noticeFor: "a2" } });
  });
});

describe("MarketingService other rules", () => {
  it("editing a Tested draft returns it to Draft and clears the test", async () => {
    const { svc, prisma } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign());
    await svc.update(admin, "c1", { subject: "New subject" });
    expect(prisma.marketingCampaign.updateMany.mock.calls[0][0].data).toMatchObject({ status: "DRAFT", testSentAt: null });
  });

  it("the test goes to the admin's own address and marks the email Tested", async () => {
    const { svc, prisma, email } = await setup();
    prisma.marketingCampaign.findUnique.mockResolvedValue(campaign({ status: "DRAFT", testSentAt: null }));
    await svc.test(admin, "c1");
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: "boss@naampata.com", text: expect.stringContaining("Unsubscribe:") }));
    expect(prisma.marketingCampaign.updateMany.mock.calls[0][0].data.status).toBe("TESTED");
  });

  it("link checker accepts the site and rejects look-alikes", () => {
    expect(foreignLinks("see https://naampata.com and https://naampata.com/a?b=1")).toEqual([]);
    expect(foreignLinks("http://naampata.com https://naampata.com.evil.io www.other.com")).toHaveLength(3);
  });

  it("unsubscribe token is verified and flips marketingOptIn off", async () => {
    const { svc, prisma } = await setup();
    const token = signUnsubscribeToken("s3cret-s3cret", "user-1");
    expect(verifyUnsubscribeToken("s3cret-s3cret", token)).toBe("user-1");
    expect(verifyUnsubscribeToken("other-secret", token)).toBeNull();
    await expect(svc.unsubscribe(token)).resolves.toEqual({ unsubscribed: true });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { marketingOptIn: false } });
    await expect(svc.unsubscribe(token + "x")).rejects.toBeInstanceOf(BadRequestException);
  });
});
