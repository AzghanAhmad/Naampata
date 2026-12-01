import { DELIVERY_LABEL, FAR_CITY_LABEL, type ItemBase, type ItemCardData, type LatLng } from "@/types/item";

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const km = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} km away`;

/** "Serves Austin", "Serves Kenya", "Serves 3 countries" or "Serves everywhere", from the stored scope. */
export function reachSentence(r: ItemBase["reach"]): string {
  if (r.level === "WORLDWIDE") {
    const n = r.countries?.length ?? 0;
    return n === 0 ? "Serves everywhere" : n === 1 ? `Serves ${r.place || "1 country"}` : `Serves ${n} countries${r.place ? `: ${r.place}` : ""}`;
  }
  return `Serves ${r.place}`;
}
const serves = (c: Pick<ItemCardData, "reach">, _viewerCountry?: string) => reachSentence(c.reach);

/**
 * Rule 4.9.1 location line, exactly one per card. Auctions take distance from the VENUE pin only
 * (exception 21); the server decides whether the pin is inside the viewer's radius (distanceFromPin).
 * A checked venue area joins the line only next to a real distance (Rule 4.9.1.1, AU 4.1.7).
 */
export function locationLine(c: Pick<ItemCardData, "delivery" | "reach" | "distanceKm" | "distanceFromPin" | "venue">, viewerCountry?: string): string {
  if (c.delivery === "ONLINE") return "Online";
  const inRange = c.distanceFromPin && c.distanceKm !== undefined;
  const area = inRange && c.venue?.areaChecked && c.venue.area ? ` · ${c.venue.area}` : "";
  if (c.delivery === "HYBRID") return inRange ? `${km(c.distanceKm!)}${area} · Also online` : `Online · ${serves(c, viewerCountry)}`;
  return inRange ? `${km(c.distanceKm!)}${area}` : serves(c, viewerCountry);
}

/** Rule 4.9.3 truth line: every fact behind the distance, in words. */
export function truthLine(item: Pick<ItemBase, "delivery" | "venue" | "reach" | "farCityDeclaration">): string {
  const parts: string[] = [];
  if (item.venue) parts.push(`Happens in ${item.venue.cityName}${item.venue.area ? ` (${item.venue.area})` : ""}`);
  else parts.push("Happens online");
  parts.push(reachSentence(item.reach));
  if (item.delivery) parts.push(DELIVERY_LABEL[item.delivery]);
  if (item.farCityDeclaration) parts.push(FAR_CITY_LABEL[item.farCityDeclaration]);
  return parts.join(" · ");
}

export function venueAddress(v: NonNullable<ItemBase["venue"]>) {
  return [v.name, v.street, v.landmark, v.area, v.region ? `${v.cityName}, ${v.region}` : v.cityName, v.countryName].filter(Boolean).join(", ");
}
