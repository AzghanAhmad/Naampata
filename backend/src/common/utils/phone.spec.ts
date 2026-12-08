import { toE164 } from "./phone";

describe("toE164", () => {
  it("normalizes typed numbers using the listing country", () => {
    expect(toE164("(512) 555-0101", "US")).toBe("+15125550101");
    expect(toE164("0423 5550103", "PK")).toBe("+924235550103");
    expect(toE164("00 92 42 35550103")).toBe("+924235550103");
    expect(toE164("+1 512-555-0101")).toBe("+15125550101");
  });
  it("leaves empty and unreadable values alone", () => {
    expect(toE164(undefined)).toBeUndefined();
    expect(toE164("12")).toBe("12");
  });
});
