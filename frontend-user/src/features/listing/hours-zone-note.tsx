"use client";

import { useEffect, useState } from "react";
import { viewerInOtherZone } from "@/lib/hours";

/** BL 4.9.9: "Shown in Lahore time" only for a visitor whose own time zone differs from the listing's. Nothing while unknown. */
export function HoursZoneNote({ timezone, cityName }: { timezone: string; cityName: string }) {
  const [other, setOther] = useState(false);
  useEffect(() => setOther(viewerInOtherZone(timezone)), [timezone]);
  return other ? <span>Shown in {cityName} time</span> : null;
}
