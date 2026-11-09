import type { FollowerEntry, ListingHistoryEntry } from "@/types/listing";
import type { ItemStats } from "@/types/item";

export const listingHistory: Record<string, ListingHistoryEntry[]> = {
  "l-1": [
    { id: "lh-1", title: "Description updated", detail: "Passed the check and went public", actor: "You", at: "2026-10-20T09:00:00Z" },
    { id: "lh-2", title: "Offer published", detail: "20% off all birthday cakes this week", actor: "You", at: "2026-10-24T10:00:00Z" },
    { id: "lh-3", title: "Paid Plan started", detail: "Yearly · Google Play", actor: "You", at: "2026-03-01T10:00:00Z" },
    { id: "lh-4", title: "Map pin confirmed", actor: "You", at: "2026-06-02T11:00:00Z" },
    { id: "lh-6", title: "Map pin moved", detail: "Old: 30.26690, -97.74290 · New: 30.26720, -97.74310", actor: "NAAMPATA team", at: "2026-07-14T15:00:00Z" },
    { id: "lh-5", title: "Listing went live", actor: "You", at: "2026-06-01T09:00:00Z" },
  ],
};

export const itemStats: ItemStats[] = [
  { itemId: "i-1", views: 812, saves: 41, shares: 9, contacts: 77 },
  { itemId: "i-2", views: 230, saves: 18, shares: 4, contacts: 12 },
  { itemId: "i-6", views: 1420, saves: 63, shares: 21, contacts: 88 },
  { itemId: "i-11", views: 640, saves: 22, shares: 5, contacts: 31 },
  { itemId: "i-14", views: 310, saves: 9, shares: 2, contacts: 14 },
  { itemId: "i-15", views: 205, saves: 11, shares: 1, contacts: 6 },
];

/** City centres and IANA zones from NAAMPATA's own GeoNames copy (BL 4.5.4, 4.9.10). Mock subset. */
export const cityGeo: Record<string, { lat: number; lng: number; timezone: string; radiusKm: number }> = {
  "4671654": { lat: 30.2672, lng: -97.7431, timezone: "America/Chicago", radiusKm: 25 },
  "4887398": { lat: 41.8781, lng: -87.6298, timezone: "America/Chicago", radiusKm: 30 },
  "5419384": { lat: 39.7392, lng: -104.9903, timezone: "America/Denver", radiusKm: 25 },
  "4699066": { lat: 29.7604, lng: -95.3698, timezone: "America/Chicago", radiusKm: 35 },
  "4684888": { lat: 32.7767, lng: -96.797, timezone: "America/Chicago", radiusKm: 30 },
  "4930956": { lat: 42.3601, lng: -71.0589, timezone: "America/New_York", radiusKm: 20 },
  "6167865": { lat: 43.6532, lng: -79.3832, timezone: "America/Toronto", radiusKm: 30 },
  "2643743": { lat: 51.5074, lng: -0.1278, timezone: "Europe/London", radiusKm: 30 },
  "2643123": { lat: 53.4808, lng: -2.2426, timezone: "Europe/London", radiusKm: 20 },
  "5128581": { lat: 40.7128, lng: -74.006, timezone: "America/New_York", radiusKm: 30 },
};

/** Stored areas per city with a centre point and Live-listing count (BL 4.4.12, Rulebook 4.4.14.1). */
export const storedAreas: { cityId: string; name: string; lat: number; lng: number; listings: number; geonames: boolean }[] = [
  { cityId: "4671654", name: "Downtown", lat: 30.2669, lng: -97.7428, listings: 42, geonames: true },
  { cityId: "4671654", name: "East Austin", lat: 30.2621, lng: -97.7206, listings: 18, geonames: true },
  { cityId: "4671654", name: "South Congress", lat: 30.2468, lng: -97.7501, listings: 25, geonames: true },
  { cityId: "4671654", name: "Riverside", lat: 30.2405, lng: -97.7262, listings: 9, geonames: true },
  { cityId: "4671654", name: "Dove Springs", lat: 30.1903, lng: -97.7369, listings: 2, geonames: false },
  { cityId: "4887398", name: "Wicker Park", lat: 41.9088, lng: -87.6796, listings: 31, geonames: true },
  { cityId: "4887398", name: "Lincoln Park", lat: 41.9214, lng: -87.6513, listings: 27, geonames: true },
  { cityId: "5419384", name: "LoDo", lat: 39.753, lng: -105.0, listings: 20, geonames: true },
  { cityId: "5419384", name: "Capitol Hill", lat: 39.7312, lng: -104.9826, listings: 14, geonames: true },
];

/** Product suggestion pool: product word plus its category parent (BL 4.13.3). */
export const productPool: { name: string; parent: string }[] = [
  { name: "Birthday cakes", parent: "Cakes" }, { name: "Cupcakes", parent: "Cakes" }, { name: "Wedding cakes", parent: "Cakes" },
  { name: "Cheesecake", parent: "Cakes" }, { name: "Sourdough bread", parent: "Bread" }, { name: "Bagels", parent: "Bread" },
  { name: "Croissants", parent: "Pastries" }, { name: "Cinnamon rolls", parent: "Pastries" }, { name: "Coffee", parent: "Hot drinks" },
  { name: "Cookies", parent: "Baked goods" }, { name: "Leak repair", parent: "Plumbing services" }, { name: "Drain cleaning", parent: "Plumbing services" },
  { name: "Screen replacement", parent: "Phone repairs" }, { name: "Battery replacement", parent: "Phone repairs" }, { name: "Teeth whitening", parent: "Dental treatments" },
  { name: "Website design", parent: "Web services" },
];

/** BL 4.13.11.2 starting "not a product" list (admin-editable on the server). */
export const notAProduct = {
  anywhere: ["cheap", "cheapest", "best", "near me", "no 1", "number one", "sasta", "sasti", "behtareen", "سستا", "سستی", "بہترین"],
  aloneOnly: ["top", "sale", "discount", "offer", "deal", "free", "new", "latest"],
};

export const followers: Record<string, FollowerEntry[]> = {
  "l-1": [
    { id: "f-1", displayName: "Emily C.", followedAt: "2026-10-30T12:00:00Z" },
    { id: "f-2", displayName: "Jason W.", followedAt: "2026-10-21T09:30:00Z" },
    { id: "f-3", displayName: "Megan L.", followedAt: "2026-09-02T17:10:00Z" },
    { id: "f-4", displayName: "Carlos R.", followedAt: "2026-08-15T08:45:00Z" },
  ],
};

/** ALBUMS_PAID is a backend admin setting never shown to businesses (BL 4.11.7). Mock value. */
export const ALBUMS_PAID_MOCK = 5;
/** PIN_MAP_LOADS_PER_DAY (ML 6.10) is enforced by the server. Mock value. */
export const PIN_MAP_LOADS_PER_DAY_MOCK = 20;
