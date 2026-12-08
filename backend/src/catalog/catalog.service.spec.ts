import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Principal } from "../common/interfaces/principal";
import { CatalogDocsService } from "./catalog-docs.service";
import { CatalogListsService } from "./catalog-lists.service";

const admin: Principal = { id: "a1", type: "ADMIN", email: "root@naampata.test", roles: ["SUPER_ADMIN"], permissions: [] };

function setup() {
  const tx: any = {
    listEntry: { create: jest.fn(), update: jest.fn(), delete: jest.fn(), createMany: jest.fn() },
    adminDocument: { create: jest.fn(), upsert: jest.fn(), findUnique: jest.fn() },
    businessCategory: { create: jest.fn(), delete: jest.fn() },
  };
  const prisma: any = {
    listEntry: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn() },
    adminDocument: { findUnique: jest.fn().mockResolvedValue({ key: "seeded" }), findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn() },
    adminUser: { findMany: jest.fn().mockResolvedValue([]) },
    businessCategory: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn(), aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: 1 } }), findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const audit: any = { recordInTx: jest.fn() };
  return { tx, prisma, audit, lists: new CatalogListsService(prisma, audit), docs: new CatalogDocsService(prisma, audit) };
}

describe("CatalogListsService", () => {
  it("adds a domain entry lower-cased and logs it", async () => {
    const { lists, tx, audit } = setup();
    await lists.add(admin, "link-domains", "  Bad-Site.COM ", "Test reason");
    expect(tx.listEntry.create.mock.calls[0][0].data).toMatchObject({ listId: "link-domains", value: "bad-site.com", valueKey: "bad-site.com", addedById: "a1" });
    expect(audit.recordInTx.mock.calls[0][1]).toMatchObject({ action: "LIST_ENTRY_ADDED", resourceId: "link-domains", reason: "Test reason" });
  });

  it("refuses a domain that is not a domain", async () => {
    const { lists } = setup();
    await expect(lists.add(admin, "link-domains", "not a domain", "Test reason")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("answers 409 for a duplicate entry", async () => {
    const { lists, tx } = setup();
    tx.listEntry.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" }));
    await expect(lists.add(admin, "banned-words", "replica", "Test reason")).rejects.toBeInstanceOf(ConflictException);
  });

  it("does not let a list that forbids adding take new entries", async () => {
    const { lists } = setup();
    await expect(lists.add(admin, "product-suggestions", "cold brew", "Test reason")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("will not remove a business category that businesses use", async () => {
    const { lists, prisma } = setup();
    prisma.businessCategory.findUnique.mockResolvedValue({ id: "c1", name: "Bakeries", _count: { businesses: 3, children: 0 } });
    await expect(lists.remove(admin, "business-categories", "c1", "Test reason")).rejects.toBeInstanceOf(ConflictException);
  });
});

describe("CatalogDocsService", () => {
  it("keeps at least one reason", async () => {
    const { docs } = setup();
    await expect(docs.setReasons(admin, "action:remove", ["  "])).rejects.toBeInstanceOf(BadRequestException);
  });

  it("checks a decision reason against the saved list when there is one", async () => {
    const { docs, prisma } = setup();
    prisma.adminDocument.findUnique.mockResolvedValue({ value: { reasons: ["Custom reason"] } });
    await expect(docs.reasonAllowed("remove", "Custom reason", ["Spam"])).resolves.toBe(true);
    await expect(docs.reasonAllowed("remove", "Spam", ["Spam"])).resolves.toBe(false);
    prisma.adminDocument.findUnique.mockResolvedValue(null);
    await expect(docs.reasonAllowed("remove", "Spam", ["Spam"])).resolves.toBe(true);
  });

  it("refuses to flip the marketing switch here", async () => {
    const { docs, prisma } = setup();
    prisma.platformSetting = { findUnique: jest.fn().mockResolvedValue(null) };
    await expect(docs.setEmergency(admin, "marketing", true, "Test reason")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("pauses chat and reports it paused", async () => {
    const { docs, prisma, tx } = setup();
    prisma.platformSetting = { findUnique: jest.fn().mockResolvedValue(null) };
    prisma.adminDocument.findUnique.mockResolvedValue(null);
    const state = await docs.setEmergency(admin, "chat", true, "Test reason");
    expect(state.chatPaused).toBe(true);
    expect(tx.adminDocument.upsert).toHaveBeenCalled();
  });
});
