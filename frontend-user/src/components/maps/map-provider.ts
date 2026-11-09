import { env } from "@/config/env";

/**
 * The one module that knows the map vendor (TS 5.3). Only three Google products are allowed:
 * Maps Embed (one business), Maps JavaScript (web pin screen only) and the "Open in Google Maps"
 * link. No Geocoding, Places or Routes (ML 6.6).
 */
export const mapProvider = {
  embedUrl({ plusCode, point, approximate }: { plusCode?: string; point?: { lat: number; lng: number }; approximate?: boolean }) {
    if (!env.googleMapsApiKey) return null;
    const key = encodeURIComponent(env.googleMapsApiKey);
    if (approximate && point) return `https://www.google.com/maps/embed/v1/view?key=${key}&center=${point.lat},${point.lng}&zoom=14`;
    if (plusCode) return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${encodeURIComponent(plusCode)}`;
    if (point) return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${point.lat},${point.lng}`;
    return null;
  },
  openExternalUrl({ plusCode, point }: { plusCode?: string; point?: { lat: number; lng: number } }) {
    const q = plusCode ?? (point ? `${point.lat},${point.lng}` : "");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  },
  javascriptApiUrl() {
    return env.googleMapsApiKey ? `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(env.googleMapsApiKey)}&v=weekly&loading=async` : null;
  },
};
