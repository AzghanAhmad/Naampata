import { findBurst } from "./admin-watch.service";

const H = 3600_000;
const at = (ms: number) => new Date(1_700_000_000_000 + ms);

describe("findBurst", () => {
  it("finds 5 within 2 hours", () => {
    const times = [0, 10, 20, 30, 40].map((m) => at(m * 60_000));
    expect(findBurst(times, 5, 2 * H)).toEqual(at(40 * 60_000));
  });
  it("returns null when spread out", () => {
    const times = [0, 1, 2, 3, 4].map((h) => at(h * H));
    expect(findBurst(times, 5, 2 * H)).toBeNull();
  });
  it("returns null below the count", () => {
    expect(findBurst([at(0), at(1000)], 5, 2 * H)).toBeNull();
  });
});
