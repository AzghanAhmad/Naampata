/**
 * Item clocks are stored in UTC and shown in each viewer's own zone (Rulebook 6.7.1). Times typed on a
 * form are wall-clock times in the ITEM's zone — the venue city's for auctions (Rule 6.7.2, AU 5.6).
 */

const DAY_MS = 86_400_000;

function partsIn(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

function offsetMs(date: Date, timeZone: string) {
  const p = partsIn(date, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - date.getTime();
}

export function browserZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** "2026-11-14T10:00" typed in `timeZone` → the UTC instant. */
export function zonedToUtc(local: string, timeZone: string): Date {
  const [date, time = "00:00"] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = offsetMs(new Date(guess), timeZone);
  let ts = guess - first;
  const second = offsetMs(new Date(ts), timeZone);
  if (second !== first) ts = guess - second;
  return new Date(ts);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC instant → "yyyy-mm-ddThh:mm" wall clock in `timeZone`, for datetime-local inputs. */
export function utcToZonedInput(iso: string | Date, timeZone: string): string {
  const p = partsIn(typeof iso === "string" ? new Date(iso) : iso, timeZone);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
}

/** Exception 11 / AU 4.1 field 18: with no end typed, the auction ends at 23:59 venue time on its start date. */
export function endOfStartDay(localStart: string, timeZone: string): Date {
  return zonedToUtc(`${localStart.slice(0, 10)}T23:59`, timeZone);
}

/** AU 4.1 field 18: a 23:59 start leaves no end to compute, so the end becomes required. */
export const startsAtEndOfDay = (localStart: string) => localStart.slice(11, 16) === "23:59";

const viewerDateTime = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** Shown in the viewer's own zone (Rule 6.7.1). */
export const formatViewerDateTime = (iso: string) => viewerDateTime.format(new Date(iso));

function dayKey(date: Date, timeZone?: string) {
  const p = partsIn(date, timeZone ?? browserZone());
  return Date.UTC(p.y, p.m - 1, p.d);
}

/** Rule 5.10.5 timing badge, worked out in the VIEWER's zone. */
export function timingBadge(startsAt: string, now = new Date(), timeZone?: string): string {
  const start = new Date(startsAt);
  if (start.getTime() <= now.getTime()) return "Live now";
  const diff = Math.round((dayKey(start, timeZone) - dayKey(now, timeZone)) / DAY_MS);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `Starts ${shortDay.format(start)}`;
}

/**
 * Rule 2.5.3: the Buy days box allows only the days the item can still use before its end, counted the way
 * days are used (one at first visibility, one more at each 24-hour point), less the days already on it.
 * The server is authoritative; this mirrors it for the preview.
 */
export function maxBuyableDays(input: { visibleFrom: string; endsAt?: string; daysLeft: number }, now = Date.now()): number {
  const cap = 180; // Rule 2.4.4
  if (!input.endsAt) return cap;
  const start = Math.max(now, new Date(input.visibleFrom).getTime());
  const end = new Date(input.endsAt).getTime();
  if (end <= start) return 0;
  return Math.max(0, Math.min(cap, Math.ceil((end - start) / DAY_MS) - input.daysLeft));
}

/** AU 4.1.2: Visible until = the earlier of Auction ends and the moment the days run out. */
export function computeVisibleUntil(input: { visibleFrom: string; endsAt?: string; daysLeft: number }, now = Date.now()): string | undefined {
  if (input.daysLeft <= 0) return undefined;
  const start = Math.max(now, new Date(input.visibleFrom).getTime());
  const runout = start + input.daysLeft * DAY_MS;
  const end = input.endsAt ? new Date(input.endsAt).getTime() : Infinity;
  return new Date(Math.min(runout, end)).toISOString();
}
