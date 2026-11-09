import type { ConsumerRequest } from "@/types/engagement";

/** RQ 4.2.1: days while more than 48 h remain, then hours, then minutes under 1 h; always rounded down. */
export function expiresIn(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "Expired";
  const h = ms / 3600000;
  if (h > 48) return `Expires in ${Math.floor(h / 24)} days`;
  if (h >= 1) return `Expires in ${Math.floor(h)} ${Math.floor(h) === 1 ? "hour" : "hours"}`;
  const m = Math.max(1, Math.floor(ms / 60000));
  return `Expires in ${m} ${m === 1 ? "minute" : "minutes"}`;
}

/** RQ 4.1.1: one reach badge; Requests has no Regional reach. */
export function reachBadge(w: ConsumerRequest["where"]) {
  return w.kind === "CITIES" ? "Local" : w.kind === "COUNTRY" ? "National" : "Worldwide";
}

/** RQ 4.2: one location line — the chosen cities, the country, or "Worldwide". */
export function locationLine(w: ConsumerRequest["where"]) {
  return w.kind === "CITIES" ? w.cities.join(", ") : w.kind === "COUNTRY" ? w.country : "Worldwide";
}

/** Rule 5.10.2: the poster is never named to a business. */
export function posterLine(w: ConsumerRequest["where"]) {
  return w.kind === "WORLDWIDE" ? "A user looking worldwide" : `A user in ${w.kind === "CITIES" ? w.cities[0] : w.country}`;
}

export const RESPONDED_LABEL = (n: number) => `${n} ${n === 1 ? "business" : "businesses"} responded`;
export const NO_GUARANTEE = "This request was written by a customer, not by NAAMPATA. NAAMPATA does not check whether the need is real or whether the person will go ahead. Never send goods or money before you have agreed terms directly.";
