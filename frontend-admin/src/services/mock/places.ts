import type { GeoUpdateStatus, UpdateReportRow } from "@/types/place";
import { daysAgo } from "./helpers";

export const updateReport: UpdateReportRow[] = [
  { id: "ur-1", kind: "moved_or_missing", place: "Eastside (GeoNames 4671654)", note: "ID missing in the latest dump" },
  { id: "ur-2", kind: "admin_differs", place: "Chicago radius", adminValue: "35 km", geonamesValue: "29 km", note: "Set by hand" },
  { id: "ur-3", kind: "admin_differs", place: "South Congress centre", adminValue: "30.2460, -97.7500", geonamesValue: "30.2500, -97.7450", note: "Set by hand" },
  { id: "ur-4", kind: "changed_in_use", place: "Midtown (Houston)", note: "GeoNames renamed to “Midtown District”; 410 records use it" },
  { id: "ur-5", kind: "same_looking", place: "Springfield (IL) · Springfield (MO)", note: "Same-looking city pair" },
];

/** ML 11 / Rulebook 14.6: the pending GeoNames and Natural Earth updates a Super Admin may apply. */
export const geoUpdates: GeoUpdateStatus[] = [
  { source: "GeoNames", available: "Monthly dump of the 1st", lastAppliedAt: daysAgo(34), lastAppliedBy: "Emily Carter" },
  { source: "Natural Earth", available: "Version 5.1.2", lastAppliedAt: daysAgo(210), lastAppliedBy: "Sarah Johnson" },
];
