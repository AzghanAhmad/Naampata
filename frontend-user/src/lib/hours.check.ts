import { normalizeZone, viewerInOtherZone } from "./hours";

const at = new Date("2026-06-15T12:00:00Z");
const cases: Array<[string, boolean, boolean]> = [
  ["Karachi vs Karachi", viewerInOtherZone("Asia/Karachi", at, "Asia/Karachi"), false],
  ["Lahore alias", viewerInOtherZone("Asia/Lahore", at, "Asia/Karachi"), false],
  ["PKT label", viewerInOtherZone("PKT", at, "Asia/Karachi"), false],
  ["Pakistan Standard Time", viewerInOtherZone("Pakistan Standard Time", at, "Asia/Karachi"), false],
  ["UTC viewer", viewerInOtherZone("Asia/Karachi", at, "UTC"), true],
  ["New York viewer", viewerInOtherZone("Asia/Karachi", at, "America/New_York"), true],
  ["empty listing zone", viewerInOtherZone("", at, "UTC"), false],
  ["unknown listing zone", viewerInOtherZone("Nowhere/Land", at, "UTC"), false],
  ["empty viewer", viewerInOtherZone("Asia/Karachi", at, ""), false],
];
for (const [name, got, want] of cases) if (got !== want) throw new Error(`hours check "${name}": got ${got}, wanted ${want}`);
if (normalizeZone("Lahore") !== "Asia/Karachi") throw new Error("hours check: Lahore should normalise to Asia/Karachi");
