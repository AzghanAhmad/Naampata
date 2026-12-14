/**
 * Pure parsers for the GeoNames dump files named in Rulebook 4.4.2.1 (tab separated, UTF-8, '#' comment lines).
 * Data: https://download.geonames.org/export/dump/ (CC BY 4.0; credited on the Credits page).
 */

export interface GnCountry {
  code: string;
  name: string;
  geonameId: number;
  population: number;
}
export interface GnRegion {
  countryCode: string;
  admin1Code: string;
  name: string;
  asciiName: string;
  geonameId: number;
}
export interface GnDistrict {
  countryCode: string;
  admin1Code: string;
  admin2Code: string;
  name: string;
}
export interface GnCity {
  geonameId: number;
  name: string;
  asciiName: string;
  alternateNames: string[];
  latitude: number;
  longitude: number;
  countryCode: string;
  admin1Code: string;
  admin2Code: string;
  population: number;
  timeZone: string;
  featureClass: string;
  featureCode: string;
}

const lines = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
const int = (v: string | undefined) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : 0;
};

/** countryInfo.txt: ISO, ISO3, ISO-Numeric, fips, Country, Capital, Area, Population, Continent, ..., geonameid (index 16). */
export function parseCountryInfo(text: string): GnCountry[] {
  const out: GnCountry[] = [];
  for (const line of lines(text)) {
    const c = line.split("\t");
    const code = c[0]?.trim().toUpperCase();
    const geonameId = int(c[16]);
    if (!code || code.length !== 2 || !c[4] || !geonameId) continue;
    out.push({ code, name: c[4].trim(), geonameId, population: int(c[7]) });
  }
  return out;
}

/** admin1CodesASCII.txt: "PK.04<TAB>Punjab<TAB>Punjab<TAB>1168700". */
export function parseAdmin1(text: string): GnRegion[] {
  const out: GnRegion[] = [];
  for (const line of lines(text)) {
    const c = line.split("\t");
    const [countryCode, admin1Code, ...rest] = (c[0] ?? "").split(".");
    const geonameId = int(c[3]);
    if (!countryCode || !admin1Code || rest.length || !c[1] || !geonameId) continue;
    out.push({ countryCode: countryCode.toUpperCase(), admin1Code, name: c[1].trim(), asciiName: (c[2] || c[1]).trim(), geonameId });
  }
  return out;
}

/** admin2Codes.txt: "PK.04.1234<TAB>Gujranwala District<TAB>Gujranwala District<TAB>1176615". Used for district names. */
export function parseAdmin2(text: string): GnDistrict[] {
  const out: GnDistrict[] = [];
  for (const line of lines(text)) {
    const c = line.split("\t");
    const parts = (c[0] ?? "").split(".");
    if (parts.length !== 3 || !c[1]) continue;
    out.push({ countryCode: parts[0].toUpperCase(), admin1Code: parts[1], admin2Code: parts[2], name: c[1].trim() });
  }
  return out;
}

export const districtKey = (countryCode: string, admin1Code: string, admin2Code: string) => `${countryCode}.${admin1Code}.${admin2Code}`;

/**
 * cities1000.txt columns: 0 geonameid, 1 name, 2 asciiname, 3 alternatenames (comma list), 4 latitude, 5 longitude,
 * 6 feature class, 7 feature code, 8 country code, 9 cc2, 10 admin1, 11 admin2, 12 admin3, 13 admin4, 14 population, ... 17 timezone.
 */
export function parseCities(text: string, opts: { populatedPlacesOnly?: boolean } = {}): GnCity[] {
  const out: GnCity[] = [];
  for (const line of lines(text)) {
    const c = line.split("\t");
    const geonameId = int(c[0]);
    const latitude = Number.parseFloat(c[4] ?? "");
    const longitude = Number.parseFloat(c[5] ?? "");
    const countryCode = c[8]?.trim().toUpperCase();
    if (!geonameId || !c[1] || !countryCode || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    // A per-country file (PK.txt) holds every feature. Keep towns and cities: feature class P, minus PPLX (a quarter of a city) and PPLH/PPLW (historical, destroyed).
    if (opts.populatedPlacesOnly && (c[6] !== "P" || ["PPLX", "PPLH", "PPLW", "PPLQ"].includes(c[7]))) continue;
    out.push({
      geonameId,
      name: c[1].trim(),
      asciiName: (c[2] || c[1]).trim(),
      alternateNames: (c[3] ?? "").split(",").map((a) => a.trim()).filter(Boolean),
      latitude,
      longitude,
      countryCode,
      admin1Code: (c[10] ?? "").trim(),
      admin2Code: (c[11] ?? "").trim(),
      population: int(c[14]),
      timeZone: (c[17] ?? "").trim(),
      featureClass: (c[6] ?? "").trim(),
      featureCode: (c[7] ?? "").trim(),
    });
  }
  return out;
}

/** Lower-case, accent-free form used to match an imported city to a row that already exists. */
export const normalizeName = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Alternate names kept for search: de-duplicated, ASCII-ish first, capped so one row stays small. */
export function searchNames(city: Pick<GnCity, "name" | "asciiName" | "alternateNames">, max = 600): string {
  const seen = new Set([city.name.toLowerCase(), city.asciiName.toLowerCase()]);
  const kept: string[] = [];
  let size = 0;
  for (const a of city.alternateNames) {
    const k = a.toLowerCase();
    if (seen.has(k) || a.length > 60) continue;
    seen.add(k);
    if (size + a.length + 1 > max) break;
    kept.push(a);
    size += a.length + 1;
  }
  return kept.join(",");
}

/** Most populous first; ties by name. The importer processes cities in this order so the biggest city wins a shared slug. */
export const byPopulationDesc = (a: Pick<GnCity, "population" | "name">, b: Pick<GnCity, "population" | "name">) =>
  b.population - a.population || a.name.localeCompare(b.name);
