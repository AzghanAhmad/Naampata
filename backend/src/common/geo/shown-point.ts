import { createHmac } from "crypto";

/** BL 4.5.10 / ML 8.6.2: the public sees a point 100 to 400 metres from a home-based pin, never the pin. */
export const SHOWN_POINT_MIN_METRES = 100;
export const SHOWN_POINT_MAX_METRES = 400;

const METRES_PER_DEGREE_LAT = 111_320;

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Same rule as the web app: a home-based listing with no physical location. */
export function isHomeBased(operatingModes: readonly string[] | null | undefined): boolean {
  const modes = operatingModes ?? [];
  return modes.includes("HOME_BASED") && !modes.includes("PHYSICAL");
}

export function validPoint(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * A stable point near the pin. It is derived with a server secret from the business id and the pin itself, so it
 * does not change between requests (nobody can average it back to the pin), moves when the owner moves the pin,
 * and cannot be worked out by anyone who knows the algorithm but not the secret.
 */
export function shownPoint(secret: string, businessId: string, pin: GeoPoint): GeoPoint {
  const digest = createHmac("sha256", secret).update(`shown-point:${businessId}:${pin.lat.toFixed(6)}:${pin.lng.toFixed(6)}`).digest();
  const distance = SHOWN_POINT_MIN_METRES + (digest.readUInt32BE(0) / 0xffffffff) * (SHOWN_POINT_MAX_METRES - SHOWN_POINT_MIN_METRES);
  const bearing = (digest.readUInt32BE(4) / 0xffffffff) * 2 * Math.PI;
  const dLat = (distance * Math.cos(bearing)) / METRES_PER_DEGREE_LAT;
  const dLng = (distance * Math.sin(bearing)) / (METRES_PER_DEGREE_LAT * Math.max(0.01, Math.cos((pin.lat * Math.PI) / 180)));
  const clampLat = Math.max(-90, Math.min(90, pin.lat + dLat));
  const wrapLng = ((((pin.lng + dLng + 180) % 360) + 360) % 360) - 180;
  return { lat: Number(clampLat.toFixed(5)), lng: Number(wrapLng.toFixed(5)) };
}

/** Great-circle distance in metres (used by tests and the search ranking). */
export function distanceMetres(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
