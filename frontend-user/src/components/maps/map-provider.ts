import { env } from "@/config/env";

/**
 * The one module that knows the map vendor (TS 5.3). Only three Google products are allowed:
 * Maps Embed (one business), Maps JavaScript (web pin screen only) and the "Open in Google Maps"
 * link. No Geocoding, Places or Routes (ML 6.6).
 */
/** A usable coordinate pair: finite numbers inside the valid ranges. Anything else is treated as "no pin". */
export function isValidPoint(p: { lat: number; lng: number } | null | undefined): p is { lat: number; lng: number } {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

export const mapProvider = {
  /** True when a browser key is configured. Without one, nothing is ever requested from Google. */
  hasKey: () => Boolean(env.googleMapsApiKey),
  embedUrl({ plusCode, point: rawPoint, approximate }: { plusCode?: string; point?: { lat: number; lng: number }; approximate?: boolean }) {
    if (!env.googleMapsApiKey) return null;
    const point = isValidPoint(rawPoint) ? rawPoint : undefined;
    const key = encodeURIComponent(env.googleMapsApiKey);
    if (approximate && point) return `https://www.google.com/maps/embed/v1/view?key=${key}&center=${point.lat},${point.lng}&zoom=14`;
    if (plusCode) return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${encodeURIComponent(plusCode)}`;
    if (point) return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${point.lat},${point.lng}`;
    return null;
  },
  openExternalUrl({ plusCode, point: rawPoint }: { plusCode?: string; point?: { lat: number; lng: number } }) {
    const point = isValidPoint(rawPoint) ? rawPoint : undefined;
    const q = plusCode ?? (point ? `${point.lat},${point.lng}` : "");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  },
  javascriptApiUrl() {
    return env.googleMapsApiKey ? `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(env.googleMapsApiKey)}&v=weekly&loading=async` : null;
  },
};
