"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Field, Input, Select } from "@/components/ui";
import { DAY_NAMES, passesMidnight, rangesOverlap } from "@/lib/hours";
import type { OpeningHours } from "@/types/listing";

type Day = OpeningHours["days"][number];
/** BL Step 10: open days default to all off. */
const emptyWeek = (): Day[] => [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, closed: true, ranges: [] }));

function zoneList(current: string) {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (k: "timeZone") => string[] };
  const zones = intl.supportedValuesOf?.("timeZone") ?? [];
  return zones.includes(current) ? zones : [current, ...zones];
}

/**
 * BL Step 10: per-day toggle, split ranges, Open 24 hours, and a time zone filled from the city.
 * Stored as local clock times plus the zone NAME, never an offset (BL 4.9.5, 4.9.11).
 */
export function HoursForm({ defaults, onSave, busy, cityTimezone }: { defaults?: OpeningHours; onSave: (h: OpeningHours | undefined) => void; busy?: boolean; cityTimezone?: string }) {
  const [tz, setTz] = useState(defaults?.timezone ?? cityTimezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [days, setDays] = useState<Day[]>(() => emptyWeek().map((d) => defaults?.days.find((x) => x.day === d.day) ?? d));
  const [allDay, setAllDay] = useState(() => !!defaults?.days.length && defaults.days.every((d) => d.open24h));
  const zones = useMemo(() => zoneList(tz), [tz]);
  const set = (day: number, patch: Partial<Day>) => setDays((ds) => ds.map((d) => (d.day === day ? { ...d, ...patch } : d)));
  const overlapping = days.filter((d) => !d.closed && rangesOverlap(d.ranges)).map((d) => d.day);

  function save() {
    if (allDay) return onSave({ timezone: tz, days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open24h: true, ranges: [] })) });
    const cleaned = days.map((d) => (d.closed ? { day: d.day, closed: true, ranges: [] } : { day: d.day, ranges: d.ranges }));
    // BL 4.9.2: a listing with no open day stores no hours, so it shows no status at all.
    onSave(cleaned.some((d) => !d.closed && d.ranges.length) ? { timezone: tz, days: cleaned } : undefined);
  }

  return (
    <div className="space-y-4">
      <Checkbox id="open24" label="Open 24 hours" description="Overrides all day and time settings." checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
      {!allDay && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {days.map((d) => {
            const open = !d.closed;
            const overlap = overlapping.includes(d.day);
            return (
              <li key={d.day} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <div className="w-32 pt-2">
                  <Checkbox id={`day-${d.day}`} label={DAY_NAMES[d.day]} checked={open} onChange={(e) => set(d.day, { closed: !e.target.checked, open24h: false, ranges: e.target.checked && !d.ranges.length ? [{ open: "09:00", close: "18:00" }] : d.ranges })} />
                </div>
                {open ? (
                  <div className="flex-1 space-y-2">
                    {d.ranges.map((r, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2">
                        <Input type="time" aria-label={`${DAY_NAMES[d.day]} opens`} className="w-32" invalid={overlap} value={r.open} onChange={(e) => set(d.day, { ranges: d.ranges.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)) })} />
                        <span className="text-muted">to</span>
                        <Input type="time" aria-label={`${DAY_NAMES[d.day]} closes`} className="w-32" invalid={overlap} value={r.close} onChange={(e) => set(d.day, { ranges: d.ranges.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)) })} />
                        {i > 0 && <Button variant="ghost" size="icon" aria-label="Remove time range" onClick={() => set(d.day, { ranges: d.ranges.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>}
                        {passesMidnight(r) && <span className="text-caption">Closes after midnight, the next day</span>}
                      </div>
                    ))}
                    {overlap && <p role="alert" className="text-xs font-medium text-danger">These hours overlap. Please fix the times.</p>}
                    {d.ranges.length < 2 && <Button variant="ghost" size="sm" onClick={() => set(d.day, { ranges: [...d.ranges, { open: "17:00", close: "22:00" }] })}><Plus className="h-4 w-4" />Split hours</Button>}
                  </div>
                ) : <span className="pt-2 text-sm text-muted">Closed</span>}
              </li>
            );
          })}
        </ul>
      )}
      <Field label="Time zone" htmlFor="tz" hint="Filled automatically from your city. Your hours always show in this time zone.">
        <Select id="tz" value={tz} onChange={(e) => setTz(e.target.value)}>
          {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
        </Select>
      </Field>
      <div className="flex justify-end border-t border-line pt-4">
        <Button loading={busy} disabled={overlapping.length > 0} onClick={save}>Save hours</Button>
      </div>
    </div>
  );
}
