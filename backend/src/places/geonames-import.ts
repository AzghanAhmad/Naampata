/**
 * GeoNames import core (Rulebook 4.4.2.1): countries, regions (admin1), cities and district names into Country, Region, City.
 * Shared by the CLI (scripts/import-geonames.ts) and the boot-time job (geonames-auto-import.service.ts).
 *
 * Idempotent: rows are matched by GeoNames id; rows that already exist (seeded or bootstrapped) are matched by country +
 * name (+ region) and updated in place, so ids used by businesses stay valid. Nothing is deleted, and names, slugs and
 * radii of existing rows are never changed. Data: GeoNames, CC BY 4.0 (credited on the Credits page).
 */
import { randomUUID } from "crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { slugify } from "../common/utils/slug";
import { byPopulationDesc, districtKey, normalizeName, parseAdmin1, parseAdmin2, parseCities, parseCountryInfo, searchNames } from "./geonames-parse";

const BATCH = 1000;

export interface GeonamesTexts {
  countryInfo: string;
  admin1: string;
  admin2: string;
  /** cities1000.txt, or the full per-country file (PK.txt). */
  cities: string;
}
export interface GeonamesImportOptions {
  /** Only these ISO codes; empty or undefined = every country in the files. */
  only?: Set<string> | null;
  dry?: boolean;
  /** True for per-country dump files, which hold every feature type; keeps only populated places (class P). */
  populatedPlacesOnly?: boolean;
  log?: (message: string) => void;
}
export interface GeonamesImportResult {
  countries: { created: number; updated: number };
  regions: { created: number; matched: number };
  cities: { created: number; updated: number; unchanged: number };
}

export async function runGeonamesImport(prisma: PrismaClient, texts: GeonamesTexts, opts: GeonamesImportOptions = {}): Promise<GeonamesImportResult> {
  const log = opts.log ?? (() => undefined);
  const dry = Boolean(opts.dry);
  const only = opts.only && opts.only.size ? opts.only : null;
  const keep = <T extends { countryCode: string }>(rows: T[]) => (only ? rows.filter((r) => only.has(r.countryCode)) : rows);
  const countries = parseCountryInfo(texts.countryInfo).filter((c) => !only || only.has(c.code));
  if (only && countries.length === 0) throw new Error(`None of ${[...only].join(", ")} is in countryInfo.txt.`);
  const admin1 = keep(parseAdmin1(texts.admin1));
  const districts = new Map(parseAdmin2(texts.admin2).map((d) => [districtKey(d.countryCode, d.admin1Code, d.admin2Code), d.name]));
  const cities = keep(parseCities(texts.cities, { populatedPlacesOnly: opts.populatedPlacesOnly })).sort(byPopulationDesc);
  log(`Parsed ${countries.length} countries, ${admin1.length} regions, ${districts.size} districts, ${cities.length} cities.`);
  const result: GeonamesImportResult = { countries: { created: 0, updated: 0 }, regions: { created: 0, matched: 0 }, cities: { created: 0, updated: 0, unchanged: 0 } };

  // ---- countries ---------------------------------------------------------------------------------------------
  const existingCountries = new Map((await prisma.country.findMany({ select: { code: true, geonameId: true, slug: true } })).map((c) => [c.code, c]));
  const usedCountrySlugs = new Set([...existingCountries.values()].map((c) => c.slug));
  let cNew = 0;
  let cUpd = 0;
  for (const c of countries) {
    const have = existingCountries.get(c.code);
    if (dry) { have ? cUpd++ : cNew++; continue; }
    if (have) {
      await prisma.country.update({ where: { code: c.code }, data: { geonameId: have.geonameId ?? c.geonameId, population: c.population } });
      cUpd++;
    } else {
      let slug = slugify(c.name);
      if (usedCountrySlugs.has(slug)) slug = `${slug}-${c.code.toLowerCase()}`;
      usedCountrySlugs.add(slug);
      await prisma.country.create({ data: { code: c.code, name: c.name, slug, geonameId: c.geonameId, population: c.population } });
      cNew++;
    }
  }
  log(`Countries: ${cNew} new, ${cUpd} updated.`);
  const knownCountries = new Set([...existingCountries.keys(), ...countries.map((c) => c.code)]);

  // ---- regions (admin1) --------------------------------------------------------------------------------------
  const regionRows = await prisma.region.findMany({ where: only ? { countryCode: { in: [...only] } } : undefined, select: { id: true, countryCode: true, name: true, geonameId: true, admin1Code: true } });
  const regionByGeo = new Map(regionRows.filter((r) => r.geonameId).map((r) => [r.geonameId as number, r]));
  const regionByName = new Map(regionRows.map((r) => [`${r.countryCode}|${normalizeName(r.name)}`, r]));
  const regionIdByCode = new Map<string, string>(); // "PK.04" -> region id
  const regionNameByCode = new Map<string, string>();
  const claimedRegions = new Set<string>();
  let rNew = 0;
  let rUpd = 0;
  const toCreate: Prisma.RegionCreateManyInput[] = [];
  for (const r of admin1) {
    if (!knownCountries.has(r.countryCode)) continue;
    const key = `${r.countryCode}.${r.admin1Code}`;
    regionNameByCode.set(key, r.name);
    const have = regionByGeo.get(r.geonameId) ?? (() => { const m = regionByName.get(`${r.countryCode}|${normalizeName(r.name)}`); return m && !m.geonameId && !claimedRegions.has(m.id) ? m : undefined; })();
    if (have) {
      claimedRegions.add(have.id);
      regionIdByCode.set(key, have.id);
      if (!dry && (have.geonameId !== r.geonameId || have.admin1Code !== r.admin1Code)) await prisma.region.update({ where: { id: have.id }, data: { geonameId: r.geonameId, admin1Code: r.admin1Code, asciiName: r.asciiName } });
      rUpd++;
    } else {
      rNew++;
      if (dry) continue;
      const id = randomUUID();
      regionIdByCode.set(key, id);
      toCreate.push({ id, countryCode: r.countryCode, name: r.name, geonameId: r.geonameId, admin1Code: r.admin1Code, asciiName: r.asciiName });
    }
  }
  for (let i = 0; i < toCreate.length; i += BATCH) await prisma.region.createMany({ data: toCreate.slice(i, i + BATCH), skipDuplicates: true });
  log(`Regions: ${rNew} new, ${rUpd} matched.`);
  if (!dry) {
    // Two admin1 codes can share a name inside a country; skipDuplicates dropped the second one, so re-read the ids that really exist.
    const fresh = await prisma.region.findMany({ where: only ? { countryCode: { in: [...only] } } : undefined, select: { id: true, geonameId: true } });
    const byGeo = new Map(fresh.filter((r) => r.geonameId).map((r) => [r.geonameId as number, r.id]));
    for (const r of admin1) if (byGeo.has(r.geonameId)) regionIdByCode.set(`${r.countryCode}.${r.admin1Code}`, byGeo.get(r.geonameId) as string);
  }

  // ---- cities ------------------------------------------------------------------------------------------------
  const cityRows = await prisma.city.findMany({ where: only ? { countryCode: { in: [...only] } } : undefined, select: { id: true, countryCode: true, regionId: true, name: true, slug: true, geonameId: true, population: true, latitude: true, longitude: true, timeZone: true } });
  const byGeo = new Map(cityRows.filter((c) => c.geonameId).map((c) => [c.geonameId as number, c]));
  const byName = new Map<string, typeof cityRows>();
  const slugs = new Map<string, Set<string>>();
  for (const c of cityRows) {
    if (!c.geonameId) {
      const k = `${c.countryCode}|${normalizeName(c.name)}`;
      byName.set(k, [...(byName.get(k) ?? []), c]);
    }
    (slugs.get(c.countryCode) ?? slugs.set(c.countryCode, new Set()).get(c.countryCode)!).add(c.slug);
  }
  const claimed = new Set<string>();
  let nNew = 0;
  let nUpd = 0;
  let nSame = 0;
  let pending: Prisma.CityCreateManyInput[] = [];
  let updates: Prisma.PrismaPromise<unknown>[] = [];
  const flush = async () => {
    if (pending.length) await prisma.city.createMany({ data: pending, skipDuplicates: true });
    if (updates.length) await prisma.$transaction(updates);
    pending = [];
    updates = [];
  };

  for (const g of cities) {
    if (!knownCountries.has(g.countryCode)) continue;
    const regionKey = `${g.countryCode}.${g.admin1Code}`;
    const regionId = regionIdByCode.get(regionKey) ?? null;
    const district = districts.get(districtKey(g.countryCode, g.admin1Code, g.admin2Code)) ?? null;
    const extra = { geonameId: g.geonameId, population: g.population, asciiName: g.asciiName, alternateNames: searchNames(g) || null, admin2Code: g.admin2Code || null, districtName: district };

    let have = byGeo.get(g.geonameId);
    if (!have) {
      // A row from the seed list or the bootstrap: same country and name, and either no region yet or the same region.
      have = (byName.get(`${g.countryCode}|${normalizeName(g.name)}`) ?? []).find((c) => !claimed.has(c.id) && (!c.regionId || c.regionId === regionId));
    }
    if (have) {
      claimed.add(have.id);
      const same = have.geonameId === g.geonameId && have.population === g.population && (have.regionId ?? null) === (regionId ?? have.regionId ?? null);
      if (same) { nSame++; continue; }
      nUpd++;
      if (dry) continue;
      // Only fill gaps: name, slug, radius and an existing centre point stay as they are.
      updates.push(prisma.city.update({
        where: { id: have.id },
        data: { ...extra, regionId: have.regionId ?? regionId, latitude: have.latitude ?? g.latitude, longitude: have.longitude ?? g.longitude, timeZone: have.timeZone ?? (g.timeZone || null) },
      }));
    } else {
      nNew++;
      if (dry) continue;
      const used = slugs.get(g.countryCode) ?? slugs.set(g.countryCode, new Set()).get(g.countryCode)!;
      let slug = slugify(g.name);
      if (used.has(slug)) slug = slugify(`${g.name} ${regionNameByCode.get(regionKey) ?? ""}`);
      if (used.has(slug)) slug = `${slugify(g.name)}-${g.geonameId}`;
      used.add(slug);
      pending.push({ countryCode: g.countryCode, regionId, name: g.name, slug, latitude: g.latitude, longitude: g.longitude, timeZone: g.timeZone || null, ...extra });
    }
    if (pending.length >= BATCH || updates.length >= 200) {
      await flush();
      if ((nNew + nUpd) % 10000 < BATCH) log(`  ... ${nNew} new, ${nUpd} updated`);
    }
  }
  await flush();
  log(`Cities: ${nNew} new, ${nUpd} updated, ${nSame} unchanged.${dry ? " (dry run, nothing written)" : ""}`);
  result.countries = { created: cNew, updated: cUpd };
  result.regions = { created: rNew, matched: rUpd };
  result.cities = { created: nNew, updated: nUpd, unchanged: nSame };
  return result;
}
