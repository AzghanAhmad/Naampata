export interface HoursRow {
  dayOfWeek: number;
  open24h: boolean;
  closed: boolean;
  opensAt: string | null;
  closesAt: string | null;
  timeZone: string | null;
}

const DAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function localParts(now: Date, timeZone: string): { day: number; time: string } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return { day: DAYS[get("weekday")] ?? 0, time: `${hour}:${get("minute")}` };
  } catch {
    return null; // an unknown time zone name must not break a search
  }
}

/**
 * Open right now in the business's own time zone. `null` means "no hours on file", which is shown as unknown
 * rather than closed (an honest new business must not look shut). The zone comes from the row, then the city.
 */
export function isOpenNow(hours: HoursRow[], now: Date, fallbackZone?: string | null): boolean | null {
  if (hours.length === 0) return null;
  for (const h of hours) {
    if (h.closed) continue;
    const local = localParts(now, h.timeZone ?? fallbackZone ?? "UTC");
    if (!local || local.day !== h.dayOfWeek) continue;
    if (h.open24h) return true;
    if (h.opensAt && h.closesAt && local.time >= h.opensAt && local.time < h.closesAt) return true;
  }
  return false;
}
