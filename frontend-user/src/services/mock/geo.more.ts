import type { City, Country, Region } from "@/types/geo";

/**
 * Major countries beyond the launch three, each with its main cities. [city, latitude, longitude] per region.
 * TODO(spec): the full list comes from GeoNames loaded into the API (TS 5.2); this keeps the pickers useful until then.
 */
type CountryRow = { code: string; name: string; tz: string; regions: [string, [string, number, number][]][] };

const MORE: CountryRow[] = [
  { code: "AR", name: "Argentina", tz: "America/Argentina/Buenos_Aires", regions: [["Buenos Aires", [["Buenos Aires", -34.6, -58.38]]], ["Córdoba", [["Córdoba", -31.42, -64.18]]]] },
  { code: "AU", name: "Australia", tz: "Australia/Sydney", regions: [["New South Wales", [["Sydney", -33.87, 151.21]]], ["Victoria", [["Melbourne", -37.81, 144.96]]], ["Queensland", [["Brisbane", -27.47, 153.03]]]] },
  { code: "BD", name: "Bangladesh", tz: "Asia/Dhaka", regions: [["Dhaka Division", [["Dhaka", 23.81, 90.41]]], ["Chattogram Division", [["Chattogram", 22.36, 91.78]]]] },
  { code: "BR", name: "Brazil", tz: "America/Sao_Paulo", regions: [["São Paulo State", [["São Paulo", -23.55, -46.63]]], ["Rio de Janeiro State", [["Rio de Janeiro", -22.91, -43.17]]]] },
  { code: "CN", name: "China", tz: "Asia/Shanghai", regions: [["Beijing", [["Beijing", 39.9, 116.41]]], ["Shanghai", [["Shanghai", 31.23, 121.47]]], ["Guangdong", [["Guangzhou", 23.13, 113.26]]]] },
  { code: "CO", name: "Colombia", tz: "America/Bogota", regions: [["Bogotá D.C.", [["Bogotá", 4.71, -74.07]]], ["Antioquia", [["Medellín", 6.24, -75.58]]]] },
  { code: "EG", name: "Egypt", tz: "Africa/Cairo", regions: [["Cairo Governorate", [["Cairo", 30.04, 31.24]]], ["Alexandria Governorate", [["Alexandria", 31.2, 29.92]]]] },
  { code: "FR", name: "France", tz: "Europe/Paris", regions: [["Île-de-France", [["Paris", 48.86, 2.35]]], ["Auvergne-Rhône-Alpes", [["Lyon", 45.76, 4.84]]], ["Provence-Alpes-Côte d'Azur", [["Marseille", 43.3, 5.37]]]] },
  { code: "DE", name: "Germany", tz: "Europe/Berlin", regions: [["Berlin", [["Berlin", 52.52, 13.4]]], ["Bavaria", [["Munich", 48.14, 11.58]]], ["Hamburg", [["Hamburg", 53.55, 9.99]]]] },
  { code: "IN", name: "India", tz: "Asia/Kolkata", regions: [["Maharashtra", [["Mumbai", 19.08, 72.88]]], ["Delhi", [["New Delhi", 28.61, 77.21]]], ["Karnataka", [["Bengaluru", 12.97, 77.59]]]] },
  { code: "ID", name: "Indonesia", tz: "Asia/Jakarta", regions: [["Jakarta", [["Jakarta", -6.21, 106.85]]], ["East Java", [["Surabaya", -7.25, 112.75]]]] },
  { code: "IE", name: "Ireland", tz: "Europe/Dublin", regions: [["Leinster", [["Dublin", 53.35, -6.26]]], ["Munster", [["Cork", 51.9, -8.47]]]] },
  { code: "IT", name: "Italy", tz: "Europe/Rome", regions: [["Lazio", [["Rome", 41.9, 12.5]]], ["Lombardy", [["Milan", 45.46, 9.19]]]] },
  { code: "JP", name: "Japan", tz: "Asia/Tokyo", regions: [["Tokyo", [["Tokyo", 35.68, 139.69]]], ["Osaka", [["Osaka", 34.69, 135.5]]]] },
  { code: "KE", name: "Kenya", tz: "Africa/Nairobi", regions: [["Nairobi County", [["Nairobi", -1.29, 36.82]]], ["Mombasa County", [["Mombasa", -4.04, 39.67]]]] },
  { code: "MY", name: "Malaysia", tz: "Asia/Kuala_Lumpur", regions: [["Kuala Lumpur", [["Kuala Lumpur", 3.14, 101.69]]], ["Penang", [["George Town", 5.41, 100.34]]]] },
  { code: "MX", name: "Mexico", tz: "America/Mexico_City", regions: [["Mexico City", [["Mexico City", 19.43, -99.13]]], ["Jalisco", [["Guadalajara", 20.67, -103.35]]], ["Nuevo León", [["Monterrey", 25.69, -100.32]]]] },
  { code: "NL", name: "Netherlands", tz: "Europe/Amsterdam", regions: [["North Holland", [["Amsterdam", 52.37, 4.9]]], ["South Holland", [["Rotterdam", 51.92, 4.48]]]] },
  { code: "NZ", name: "New Zealand", tz: "Pacific/Auckland", regions: [["Auckland", [["Auckland", -36.85, 174.76]]], ["Wellington", [["Wellington", -41.29, 174.78]]]] },
  { code: "NG", name: "Nigeria", tz: "Africa/Lagos", regions: [["Lagos State", [["Lagos", 6.52, 3.38]]], ["Federal Capital Territory", [["Abuja", 9.08, 7.4]]]] },
  { code: "PK", name: "Pakistan", tz: "Asia/Karachi", regions: [["Punjab", [["Lahore", 31.55, 74.34]]], ["Sindh", [["Karachi", 24.86, 67.01]]], ["Islamabad Capital Territory", [["Islamabad", 33.68, 73.05]]]] },
  { code: "PH", name: "Philippines", tz: "Asia/Manila", regions: [["Metro Manila", [["Manila", 14.6, 120.98]]], ["Cebu", [["Cebu City", 10.32, 123.89]]]] },
  { code: "SA", name: "Saudi Arabia", tz: "Asia/Riyadh", regions: [["Riyadh Province", [["Riyadh", 24.71, 46.68]]], ["Makkah Province", [["Jeddah", 21.49, 39.19]]]] },
  { code: "SG", name: "Singapore", tz: "Asia/Singapore", regions: [["Singapore", [["Singapore", 1.35, 103.82]]]] },
  { code: "ZA", name: "South Africa", tz: "Africa/Johannesburg", regions: [["Gauteng", [["Johannesburg", -26.2, 28.05]]], ["Western Cape", [["Cape Town", -33.92, 18.42]]]] },
  { code: "KR", name: "South Korea", tz: "Asia/Seoul", regions: [["Seoul", [["Seoul", 37.57, 126.98]]], ["Busan", [["Busan", 35.18, 129.08]]]] },
  { code: "ES", name: "Spain", tz: "Europe/Madrid", regions: [["Community of Madrid", [["Madrid", 40.42, -3.7]]], ["Catalonia", [["Barcelona", 41.39, 2.17]]]] },
  { code: "SE", name: "Sweden", tz: "Europe/Stockholm", regions: [["Stockholm County", [["Stockholm", 59.33, 18.07]]], ["Västra Götaland", [["Gothenburg", 57.71, 11.97]]]] },
  { code: "CH", name: "Switzerland", tz: "Europe/Zurich", regions: [["Zurich", [["Zurich", 47.38, 8.54]]], ["Geneva", [["Geneva", 46.2, 6.14]]]] },
  { code: "TH", name: "Thailand", tz: "Asia/Bangkok", regions: [["Bangkok", [["Bangkok", 13.76, 100.5]]], ["Chiang Mai", [["Chiang Mai", 18.79, 98.98]]]] },
  { code: "TR", name: "Türkiye", tz: "Europe/Istanbul", regions: [["Istanbul Province", [["Istanbul", 41.01, 28.98]]], ["Ankara Province", [["Ankara", 39.93, 32.86]]]] },
  { code: "AE", name: "United Arab Emirates", tz: "Asia/Dubai", regions: [["Dubai", [["Dubai", 25.2, 55.27]]], ["Abu Dhabi", [["Abu Dhabi", 24.45, 54.38]]]] },
  { code: "VN", name: "Vietnam", tz: "Asia/Ho_Chi_Minh", regions: [["Ho Chi Minh City", [["Ho Chi Minh City", 10.82, 106.63]]], ["Hanoi", [["Hanoi", 21.03, 105.85]]]] },
];

const slugify = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Appends the countries above to the launch data. Returns the time zone and centre of each added city. */
export function applyMoreGeo(
  countries: Country[],
  regions: Region[],
  cities: City[],
  centres: Record<string, { lat: number; lng: number }>,
): Record<string, { lat: number; lng: number; timezone: string }> {
  const meta: Record<string, { lat: number; lng: number; timezone: string }> = {};
  for (const row of MORE) {
    countries.push({ code: row.code, name: row.name, slug: row.code.toLowerCase() });
    for (const [region, list] of row.regions) {
      regions.push({ id: `${row.code.toLowerCase()}-${slugify(region)}`, name: region, countryCode: row.code });
      for (const [name, lat, lng] of list) {
        const id = `${row.code.toLowerCase()}-${slugify(name)}`;
        cities.push({ id, name, slug: slugify(name), region, countryCode: row.code });
        centres[id] = { lat, lng };
        meta[id] = { lat, lng, timezone: row.tz };
      }
    }
  }
  // The launch countries stay first; the rest follow alphabetically.
  const head = countries.splice(0, 3);
  countries.sort((a, b) => a.name.localeCompare(b.name));
  countries.unshift(...head);
  return meta;
}
