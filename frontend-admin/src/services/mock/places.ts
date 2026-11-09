import type { Area, City, GeoUpdateStatus, Region, UpdateReportRow } from "@/types/place";
import { daysAgo } from "./helpers";

export const regions: Region[] = [
  { id: "rg-pb", name: "Texas", countryCode: "US", recordsUsing: 18400 },
  { id: "rg-sd", name: "Illinois", countryCode: "US", recordsUsing: 12100 },
  { id: "rg-kp", name: "Massachusetts", countryCode: "US", recordsUsing: 4300 },
  { id: "rg-ict", name: "Colorado", countryCode: "US", recordsUsing: 5200 },
  { id: "rg-dxb", name: "Ontario", countryCode: "CA", recordsUsing: 2100 },
  { id: "rg-shj", name: "British Columbia", countryCode: "CA", recordsUsing: 640 },
  { id: "rg-eng", name: "England", countryCode: "GB", recordsUsing: 1500 },
  { id: "rg-riy", name: "New South Wales", countryCode: "AU", recordsUsing: 900 },
];

export const cities: City[] = [
  { id: "ct-lhe", name: "Austin", region: "Texas", countryCode: "US", district: "Travis County", radiusKm: 28, radiusMode: "auto", hidden: false, recordsUsing: 9800 },
  { id: "ct-khi", name: "Chicago", region: "Illinois", countryCode: "US", district: "Cook County", radiusKm: 35, radiusMode: "manual", hidden: false, recordsUsing: 11200 },
  { id: "ct-isb", name: "Denver", region: "Colorado", countryCode: "US", district: "Denver County", radiusKm: 22, radiusMode: "auto", hidden: false, recordsUsing: 5200 },
  { id: "ct-rwp", name: "Houston", region: "Texas", countryCode: "US", district: "Harris County", radiusKm: 18, radiusMode: "auto", hidden: false, recordsUsing: 3100 },
  { id: "ct-fsd", name: "Dallas", region: "Texas", countryCode: "US", district: "Dallas County", radiusKm: 16, radiusMode: "auto", hidden: false, recordsUsing: 2700 },
  { id: "ct-mux", name: "San Antonio", region: "Texas", countryCode: "US", district: "Bexar County", radiusKm: 14, radiusMode: "manual", hidden: false, recordsUsing: 1900 },
  { id: "ct-pew", name: "Boston", region: "Massachusetts", countryCode: "US", district: "Suffolk County", radiusKm: 15, radiusMode: "auto", hidden: false, recordsUsing: 2300 },
  { id: "ct-dxb", name: "Toronto", region: "Ontario", countryCode: "CA", district: "Toronto", radiusKm: 30, radiusMode: "auto", hidden: false, recordsUsing: 2100 },
  { id: "ct-shj", name: "Vancouver", region: "British Columbia", countryCode: "CA", district: "Metro Vancouver", radiusKm: 15, radiusMode: "auto", hidden: false, recordsUsing: 640 },
  { id: "ct-man", name: "Manchester", region: "England", countryCode: "GB", district: "Greater Manchester", radiusKm: 15, radiusMode: "auto", hidden: false, recordsUsing: 820 },
  { id: "ct-ruh", name: "Sydney", region: "New South Wales", countryCode: "AU", district: "Sydney", radiusKm: 32, radiusMode: "auto", hidden: false, recordsUsing: 900 },
];

export const areas: Area[] = [
  { id: "ar-1", name: "Downtown", cityId: "ct-lhe", cityName: "Austin", countryCode: "US", centre: { lat: 30.2672, lng: -97.7431 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 1240, checkedCount: 3, hidden: false },
  { id: "ar-2", name: "South Congress", cityId: "ct-lhe", cityName: "Austin", countryCode: "US", centre: { lat: 30.246, lng: -97.75 }, centreMode: "manual", source: "Typed", listingsAndVenues: 610, checkedCount: 2, hidden: false },
  { id: "ar-3", name: "Wicker Park", cityId: "ct-khi", cityName: "Chicago", countryCode: "US", centre: { lat: 41.9088, lng: -87.6796 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 980, checkedCount: 4, hidden: false },
  { id: "ar-4", name: "Midtown", cityId: "ct-rwp", cityName: "Houston", countryCode: "US", centre: { lat: 29.745, lng: -95.38 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 410, checkedCount: 1, hidden: false },
  { id: "ar-5", name: "LoDo", cityId: "ct-isb", cityName: "Denver", countryCode: "US", centre: { lat: 39.753, lng: -105.0 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 530, checkedCount: 2, hidden: false },
  { id: "ar-6", name: "Old Mill Food Court", cityId: "ct-lhe", cityName: "Austin", countryCode: "US", centre: { lat: 30.27, lng: -97.74 }, centreMode: "auto", source: "Typed", listingsAndVenues: 3, checkedCount: 0, hidden: true },
  { id: "ar-7", name: "Yorkville", cityId: "ct-dxb", cityName: "Toronto", countryCode: "CA", centre: { lat: 43.671, lng: -79.393 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 220, checkedCount: 1, hidden: false },
  { id: "ar-8", name: "Ancoats", cityId: "ct-man", cityName: "Manchester", countryCode: "GB", centre: { lat: 53.4560, lng: -2.2240 }, centreMode: "auto", source: "GeoNames", listingsAndVenues: 160, checkedCount: 2, hidden: false },
];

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
