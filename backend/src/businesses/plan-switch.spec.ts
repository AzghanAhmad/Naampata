import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { freePlanSwitchAllowed, planSourceLabel } from "./plan-switch";

describe("freePlanSwitchAllowed (ALLOW_FREE_PLAN_SWITCH)", () => {
  it("is on outside production and off in production by default", () => {
    expect(freePlanSwitchAllowed({ NODE_ENV: "development" } as never)).toBe(true);
    expect(freePlanSwitchAllowed({} as never)).toBe(true);
    expect(freePlanSwitchAllowed({ NODE_ENV: "production" } as never)).toBe(false);
  });
  it("an explicit value wins in both directions", () => {
    expect(freePlanSwitchAllowed({ NODE_ENV: "production", ALLOW_FREE_PLAN_SWITCH: "true" } as never)).toBe(true);
    expect(freePlanSwitchAllowed({ NODE_ENV: "development", ALLOW_FREE_PLAN_SWITCH: "false" } as never)).toBe(false);
  });
});

describe("planSourceLabel", () => {
  it("names the source of a Paid plan", () => {
    expect(planSourceLabel("STORE", "abcdef12-0000", "PAID")).toBe("Store purchase #abcdef12");
    expect(planSourceLabel("TEST_SWITCH", null, "PAID")).toBe("Test switch (set by the owner without a store purchase; not a real purchase)");
    expect(planSourceLabel("SEED", null, "PAID")).toBe("Seed");
    expect(planSourceLabel(null, null, "FREE")).toBe("Free plan");
  });
});

/** No admin route may set a plan: the only plan route is the owner's, and it is gated by the switch. */
describe("no admin back door for the plan", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".controller.ts")) files.push(p);
    }
  };
  walk(join(__dirname, ".."));
  it("no controller other than the owner's businesses controller has a plan route", () => {
    const offenders = files.filter((f) => !f.endsWith("businesses.controller.ts") && /@(Post|Patch|Put)\(["'`][^"'`]*plan/i.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
  it("the plan route in the businesses controller is for app users only, never admins", () => {
    const src = readFileSync(join(__dirname, "businesses.controller.ts"), "utf8");
    const block = src.slice(src.indexOf('@Post(":id/plan")'), src.indexOf('@Post(":id/plan")') + 200);
    expect(block).toContain('@Audience("USER")');
  });
  it("no admin service writes plan data", () => {
    const adminDir = join(__dirname, "..", "admin");
    const bad = readdirSync(adminDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts") && /data:\s*\{[^}]*\bplan\b/.test(readFileSync(join(adminDir, f), "utf8")));
    expect(bad).toEqual([]);
  });
});
