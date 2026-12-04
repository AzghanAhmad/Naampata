import { BadRequestException } from "@nestjs/common";
import { PlanTier } from "@prisma/client";
import { PLAN_LIMITS, POST_MAX_DAYS, assertWithinPlan, capForPlan, photoLimitMessage } from "./plan-limits";
import { validateListing } from "../listings/listing-rules";
import { ListingKind } from "@prisma/client";

const sa = (extras: Record<string, unknown[]>) => ({ extras });
const n = (k: number) => Array.from({ length: k }, (_, i) => ({ i }));

describe("plan limits (BL 6.4)", () => {
  it("holds the table numbers", () => {
    expect(PLAN_LIMITS.FREE).toMatchObject({ categories: 1, photos: 3, products: 5, links: 1, extraPhones: 0, faqs: 0, albums: false });
    expect(PLAN_LIMITS.PAID).toMatchObject({ categories: 4, photos: 200, products: 25, links: 10, extraPhones: 5, faqs: 10, albums: true });
    expect(POST_MAX_DAYS).toBe(180);
  });

  it("words the photo error as the rule says", () => {
    expect(photoLimitMessage(PlanTier.FREE)).toBe("Free listings can have up to 3 photos. Switch to Paid for up to 200.");
  });

  it("rejects Free listings over each limit", () => {
    const free = (next: object) => () => assertWithinPlan(PlanTier.FREE, next);
    expect(free({ products: ["aaa", "bbb", "ccc", "ddd", "eee"] })).not.toThrow();
    expect(free({ products: ["aaa", "bbb", "ccc", "ddd", "eee", "fff"] })).toThrow(/up to 5 products/);
    expect(free({ serviceArea: sa({ extraCategories: n(1) }) })).toThrow(/1 category/);
    expect(free({ serviceArea: sa({ extraPhones: n(1) }) })).toThrow(/Paid/);
    expect(free({ serviceArea: sa({ links: n(1) }) })).not.toThrow();
    expect(free({ serviceArea: sa({ links: n(2) }) })).toThrow(BadRequestException);
    expect(free({ serviceArea: sa({ faqs: n(1) }) })).toThrow(/FAQs/);
    expect(free({ serviceArea: sa({ albums: ["Menu"] }) })).toThrow(/albums/);
  });

  it("accepts Paid up to the caps and rejects beyond", () => {
    const paid = (next: object) => () => assertWithinPlan(PlanTier.PAID, next);
    expect(paid({ serviceArea: sa({ extraCategories: n(3), extraPhones: n(5), links: n(10), faqs: n(10), albums: ["A"] }) })).not.toThrow();
    expect(paid({ serviceArea: sa({ extraCategories: n(4) }) })).toThrow(/4 categories/);
    expect(paid({ serviceArea: sa({ extraPhones: n(6) }) })).toThrow(/5 named/);
    expect(paid({ serviceArea: sa({ links: n(11) }) })).toThrow(/10 links/);
    expect(paid({ serviceArea: sa({ faqs: n(11) }) })).toThrow(/10 FAQs/);
    expect(paid({ products: n(26) as unknown as string[] })).toThrow(/25 products/);
  });

  it("lets a downgraded listing save what it has but not add more", () => {
    const current = { products: n(8) as unknown as string[], serviceArea: sa({ links: n(4) }) };
    expect(() => assertWithinPlan(PlanTier.FREE, { products: current.products }, current)).not.toThrow();
    expect(() => assertWithinPlan(PlanTier.FREE, { products: n(9) as unknown as string[] }, current)).toThrow();
    expect(() => assertWithinPlan(PlanTier.FREE, { serviceArea: sa({ links: n(5) }) }, current)).toThrow();
  });

  it("shows only the allowed number publicly after a downgrade, keeping the data", () => {
    const b = {
      plan: PlanTier.FREE,
      products: ["a", "b", "c", "d", "e", "f", "g"],
      media: [...n(5).map(() => ({ kind: "GALLERY" })), { kind: "LOGO" }],
      serviceArea: { kind: "CITY", extras: { links: n(4), faqs: n(3), albums: ["x"], extraPhones: n(2), extraCategories: n(2) } },
    };
    const out = capForPlan(b);
    expect(out.products).toHaveLength(5);
    expect(out.media.filter((m) => m.kind === "GALLERY")).toHaveLength(3);
    expect(out.media.some((m) => m.kind === "LOGO")).toBe(true);
    const ex = (out.serviceArea as any).extras;
    expect([ex.links.length, ex.faqs.length, ex.extraPhones.length, ex.extraCategories.length, ex.albums]).toEqual([1, 0, 0, 0, undefined]);
    expect(b.products).toHaveLength(7);
    expect(capForPlan({ ...b, plan: PlanTier.PAID }).products).toHaveLength(7);
  });

  it("caps every post kind at 180 days", () => {
    const from = new Date("2026-01-01");
    for (const kind of [ListingKind.OFFER, ListingKind.EVENT, ListingKind.AUCTION, ListingKind.OPPORTUNITY]) {
      expect(() => validateListing({ kind, visibleFrom: from, visibleUntil: new Date("2026-06-30") }, false)).not.toThrow();
      expect(() => validateListing({ kind, visibleFrom: from, visibleUntil: new Date("2026-07-02") }, false)).toThrow(/180/);
    }
  });
});
