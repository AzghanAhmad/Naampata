import { distanceMetres, isHomeBased, shownPoint, validPoint } from "./shown-point";
import { ShownPointService } from "./shown-point.service";

const SECRET = "test-secret";
const pin = { lat: 30.2672, lng: -97.7431 };

describe("shownPoint", () => {
  it("is 100 to 400 metres from the pin, never the pin itself", () => {
    for (let i = 0; i < 200; i++) {
      const p = shownPoint(SECRET, `biz-${i}`, { lat: pin.lat + i * 0.001, lng: pin.lng - i * 0.001 });
      const d = distanceMetres({ lat: pin.lat + i * 0.001, lng: pin.lng - i * 0.001 }, p);
      expect(d).toBeGreaterThan(95);
      expect(d).toBeLessThan(405);
    }
  });

  it("is stable for the same business and pin, and changes when the pin moves", () => {
    const a = shownPoint(SECRET, "biz-1", pin);
    expect(shownPoint(SECRET, "biz-1", pin)).toEqual(a);
    expect(shownPoint(SECRET, "biz-1", { lat: pin.lat + 0.01, lng: pin.lng })).not.toEqual(a);
  });

  it("depends on the server secret", () => {
    expect(shownPoint("other-secret", "biz-1", pin)).not.toEqual(shownPoint(SECRET, "biz-1", pin));
  });

  it("stays valid near the poles and the date line", () => {
    const p = shownPoint(SECRET, "biz-x", { lat: 89.9999, lng: 179.9999 });
    expect(validPoint(p.lat, p.lng)).toBe(true);
  });
});

describe("isHomeBased / validPoint", () => {
  it("is home-based whenever the home-based mode is ticked", () => {
    expect(isHomeBased(["HOME_BASED"])).toBe(true);
    expect(isHomeBased(["HOME_BASED", "PHYSICAL"])).toBe(true);
    expect(isHomeBased(["PHYSICAL"])).toBe(false);
    expect(isHomeBased(undefined)).toBe(false);
  });

  it("rejects missing, non-finite and out-of-range coordinates", () => {
    expect(validPoint(null, 10)).toBe(false);
    expect(validPoint(NaN, 10)).toBe(false);
    expect(validPoint(91, 10)).toBe(false);
    expect(validPoint(10, 181)).toBe(false);
    expect(validPoint(30.2, -97.7)).toBe(true);
  });
});

describe("ShownPointService.publicPoint", () => {
  const service = new ShownPointService({ get: () => ({ refreshSecret: "x".repeat(40) }) } as never);

  it("returns the exact pin for a physical business", () => {
    expect(service.publicPoint({ id: "b1", operatingModes: ["PHYSICAL"] }, pin.lat, pin.lng)).toEqual(pin);
  });

  it("never returns the exact pin for a home-based business", () => {
    const p = service.publicPoint({ id: "b1", operatingModes: ["HOME_BASED"] }, pin.lat, pin.lng)!;
    expect(p).not.toEqual(pin);
    expect(distanceMetres(pin, p)).toBeGreaterThan(95);
  });

  it("returns null when there is no valid pin", () => {
    expect(service.publicPoint({ id: "b1", operatingModes: [] }, null, null)).toBeNull();
    expect(service.publicPoint({ id: "b1", operatingModes: [] }, 200, 10)).toBeNull();
  });
});
