import type { OpeningHours } from "@/types/listing";

type Range = { open: string; close: string };

/** An empty zone means "unknown": read in the viewer's own zone (undefined = runtime zone). */
const zoneOf = (tz: string) => normalizeZone(tz) || undefined;

function partsIn(timezone: string, at: Date) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: zoneOf(timezone),  weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const parts = Object.fromEntries(fmt.formatToParts(at).map((p) => [p.type, p.value]));
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return { day, minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** BL Step 10: a closing time earlier than (or equal to) the opening time passes midnight. */
export const passesMidnight = (r: Range) => toMinutes(r.close) <= toMinutes(r.open);

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 && h < 24 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Minute intervals of one day's ranges on a 0–2880 line, so a range past midnight keeps its length. */
function intervals(ranges: Range[]) {
  return ranges.map((r) => {
    const open = toMinutes(r.open);
    const close = toMinutes(r.close);
    return { open, close: close <= open ? close + 1440 : close };
  });
}

/** BL 4.21.3 Step 10: split hours on one day must not overlap. */
export function rangesOverlap(ranges: Range[]) {
  const iv = intervals(ranges).sort((a, b) => a.open - b.open);
  return iv.some((r, i) => i > 0 && r.open < iv[i - 1].close);
}

/**
 * Open / Closed is calculated in the business's own time zone, never the viewer's (BL 4.9.8, 9.24).
 * A range that passes midnight keeps the shop open into the next morning.
 */
export function isOpenNow(hours: OpeningHours, at = new Date()) {
  const { day, minutes } = partsIn(hours.timezone, at);
  const today = hours.days.find((d) => d.day === day);
  const yesterday = hours.days.find((d) => d.day === (day + 6) % 7);
  if (today?.open24h) return true;
  const fromYesterday = !!yesterday && !yesterday.closed && intervals(yesterday.ranges).some((r) => r.close > 1440 && minutes < r.close - 1440);
  if (fromYesterday) return true;
  if (!today || today.closed) return false;
  return intervals(today.ranges).some((r) => minutes >= r.open && minutes < r.close);
}

const ZONE_ALIASES: Record<string, string> = {
  pkt: "Asia/Karachi", "pakistan standard time": "Asia/Karachi", pakistan: "Asia/Karachi",
  karachi: "Asia/Karachi", lahore: "Asia/Karachi", islamabad: "Asia/Karachi", rawalpindi: "Asia/Karachi", faisalabad: "Asia/Karachi", wazirabad: "Asia/Karachi",
  "asia/lahore": "Asia/Karachi", "asia/islamabad": "Asia/Karachi", utc: "UTC", gmt: "UTC", z: "UTC",
};

/** Any stored zone spelling ("PKT", "Pakistan Standard Time", a city name) to an IANA name; "" when it cannot be resolved. */
export function normalizeZone(tz: string | null | undefined): string {
  const raw = (tz ?? "").trim();
  if (!raw) return "";
  const alias = ZONE_ALIASES[raw.toLowerCase()];
  const candidate = alias ?? raw;
  try { return new Intl.DateTimeFormat("en-US", { timeZone: candidate }).resolvedOptions().timeZone; } catch { return ""; }
}

/** UTC offset (minutes) of a zone at an instant, from its own wall-clock parts. */
function offsetMinutes(tz: string, at: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return Math.round((wall - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/**
 * True only when the viewer's zone really differs from the business's (BL 4.9.9). Names are compared canonically
 * (aliases such as Asia/Karachi vs its links resolve to one name) and then by actual UTC offset now and in January / July,
 * so two names for the same rules never show the note. Unknown or empty zone: no note.
 */
export function viewerInOtherZone(timezone: string, at = new Date(), viewerZone?: string) {
  const listing = normalizeZone(timezone);
  if (!listing) return false;
  try {
    // Only meaningful in the browser: on the server this would be the server's zone (UTC), so callers run it after hydration.
    const viewer = normalizeZone(viewerZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (!viewer) return false;
    if (viewer === listing) return false;
    const year = at.getUTCFullYear();
    const instants = [at, new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 6, 1))];
    return instants.some((i) => offsetMinutes(viewer, i) !== offsetMinutes(listing, i));
  } catch {
    return false;
  }
}

/**
 * Status line for the profile and cards. Hours are always shown in the business's zone (BL 4.9.7);
 * `cityName` appends "(City time)" when the viewer is elsewhere (BL 4.9.9). No hours → no status (BL 4.9.2).
 */
export function hoursSummary(hours: OpeningHours, at = new Date(), cityName?: string): { open: boolean; text: string } {
  const { day } = partsIn(hours.timezone, at);
  const today = hours.days.find((d) => d.day === day);
  const open = isOpenNow(hours, at);
  const zone = cityName && viewerInOtherZone(hours.timezone, at) ? ` (${cityName} time)` : "";
  if (today?.open24h) return { open: true, text: `Open 24 hours${zone}` };
  if (open) {
    const now = partsIn(hours.timezone, at).minutes;
    const yesterday = hours.days.find((d) => d.day === (day + 6) % 7);
    const current =
      (today && !today.closed ? today.ranges.find((x) => { const [iv] = intervals([x]); return now >= iv.open && now < iv.close; }) : undefined) ??
      yesterday?.ranges.find((x) => { const [iv] = intervals([x]); return iv.close > 1440 && now < iv.close - 1440; });
    return { open, text: current ? `Open now · ${formatTime(current.open)} – ${formatTime(current.close)}${zone}` : `Open now${zone}` };
  }
  for (let i = 0; i < 7; i++) {
    const d = hours.days.find((x) => x.day === (day + i) % 7);
    if (d && !d.closed && (d.open24h || d.ranges.length)) {
      if (i === 0 && !d.open24h && d.ranges.every((r) => toMinutes(r.open) <= partsIn(hours.timezone, at).minutes)) continue;
      return { open: false, text: `Closed · Opens ${d.open24h ? "12:00 AM" : formatTime(d.ranges[0].open)}${i === 0 ? "" : i === 1 ? " tomorrow" : ` ${DAY_NAMES[d.day]}`}${zone}` };
    }
  }
  return { open: false, text: `Closed${zone}` };
}

export function hasAnyHours(hours?: OpeningHours) {
  return !!hours && hours.days.some((d) => d.open24h || (!d.closed && d.ranges.length > 0));
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
