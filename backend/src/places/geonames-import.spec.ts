import { parseAutoImportSetting } from "./geonames-auto-import.service";
import { readZipEntry } from "./geonames-download";
import { runGeonamesImport } from "./geonames-import";
import { parseCities } from "./geonames-parse";

const T = "\t";
const COUNTRY = ["PK", "PAK", "586", "PK", "Pakistan", "Islamabad", "803940", "212742631", "AS", ".pk", "PKR", "Rupee", "92", "", "", "ur", "1168579"].join(T);
const ADMIN1 = `PK.04${T}Punjab${T}Punjab${T}1168700\nPK.05${T}Sindh${T}Sindh${T}1164551`;
const city = (id: number, name: string, cls: string, code: string, admin1: string, pop: number) =>
  [String(id), name, name, "", "30.0", "70.0", cls, code, "PK", "", admin1, "", "", "", String(pop), "", "", "Asia/Karachi", "2020-01-01"].join(T);
const CITIES = [
  city(1, "Karachi", "P", "PPLA", "05", 14000000),
  city(2, "Wazirabad", "P", "PPL", "04", 89000),
  city(3, "Tiny Quarter", "P", "PPLX", "04", 0),
  city(4, "K2", "T", "MT", "04", 0),
].join("\n");

/** A tiny in-memory stand-in for the Prisma delegates the importer uses. */
function fakePrisma(seed: { cities?: any[]; regions?: any[]; countries?: any[] } = {}) {
  const countries = [...(seed.countries ?? [])];
  const regions = [...(seed.regions ?? [])];
  const cities = [...(seed.cities ?? [])];
  let n = 100;
  const create = (rows: any[], data: any[], unique: (a: any, b: any) => boolean) => {
    let count = 0;
    for (const d of data) if (!rows.some((r) => unique(r, d))) { rows.push({ id: `id${n++}`, regionId: null, ...d }); count++; }
    return { count };
  };
  const update = (rows: any[], args: any) => Object.assign(rows.find((r) => r.id === args.where.id || r.code === args.where.code), args.data);
  const prisma: any = {
    country: {
      findMany: async () => countries,
      update: async (a: any) => update(countries, a),
      create: async (a: any) => { countries.push({ ...a.data }); },
    },
    region: {
      findMany: async () => regions,
      update: async (a: any) => update(regions, a),
      createMany: async (a: any) => create(regions, a.data, (r, d) => r.id === d.id || (r.countryCode === d.countryCode && r.name === d.name)),
    },
    city: {
      findMany: async () => cities,
      update: async (a: any) => update(cities, a),
      createMany: async (a: any) => create(cities, a.data, (r, d) => r.geonameId === d.geonameId || (r.countryCode === d.countryCode && r.slug === d.slug)),
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  return { prisma, countries, regions, cities };
}

describe("GeoNames import core", () => {
  const texts = { countryInfo: COUNTRY, admin1: ADMIN1, admin2: "", cities: CITIES };

  it("keeps only towns for a per-country file and gives each city its region (Wazirabad, Punjab)", async () => {
    const db = fakePrisma();
    const r = await runGeonamesImport(db.prisma, texts, { only: new Set(["PK"]), populatedPlacesOnly: true });
    expect(r.regions.created).toBe(2);
    expect(db.cities.map((c) => c.name).sort()).toEqual(["Karachi", "Wazirabad"]);
    const punjab = db.regions.find((x) => x.name === "Punjab");
    expect(db.cities.find((c) => c.name === "Wazirabad")).toMatchObject({ regionId: punjab.id, countryCode: "PK", geonameId: 2, population: 89000 });
  });

  it("is idempotent and links an existing seeded city to its region without renaming it", async () => {
    const db = fakePrisma({ countries: [{ code: "PK", slug: "pakistan" }], cities: [{ id: "seed1", countryCode: "PK", regionId: null, name: "Karachi", slug: "karachi", geonameId: null, latitude: 24.8, longitude: 67, timeZone: "Asia/Karachi", population: null }] });
    await runGeonamesImport(db.prisma, texts, { populatedPlacesOnly: true });
    const k = db.cities.find((c) => c.name === "Karachi");
    expect(k).toMatchObject({ id: "seed1", geonameId: 1, latitude: 24.8 });
    expect(k.regionId).toBe(db.regions.find((x) => x.name === "Sindh").id);
    const again = await runGeonamesImport(db.prisma, texts, { populatedPlacesOnly: true });
    expect(again.cities).toEqual({ created: 0, updated: 0, unchanged: 2 });
    expect(db.cities).toHaveLength(2);
  });

  it("writes nothing on a dry run", async () => {
    const db = fakePrisma();
    await runGeonamesImport(db.prisma, texts, { dry: true, populatedPlacesOnly: true });
    expect(db.cities).toHaveLength(0);
    expect(db.regions).toHaveLength(0);
  });

  it("populatedPlacesOnly drops non-places and quarters", () => {
    expect(parseCities(CITIES, { populatedPlacesOnly: true }).map((c) => c.name)).toEqual(["Karachi", "Wazirabad"]);
    expect(parseCities(CITIES)).toHaveLength(4);
  });
});

describe("GEONAMES_AUTO_IMPORT setting", () => {
  it("defaults to PK, accepts lists and ALL, and can be turned off", () => {
    expect(parseAutoImportSetting(undefined)).toEqual({ all: false, countries: ["PK"] });
    expect(parseAutoImportSetting("pk, in")).toEqual({ all: false, countries: ["PK", "IN"] });
    expect(parseAutoImportSetting("ALL")).toEqual({ all: true, countries: [] });
    expect(parseAutoImportSetting("off")).toBeNull();
  });
});

describe("readZipEntry", () => {
  it("reads a stored entry from an in-memory zip", () => {
    const name = Buffer.from("PK.txt");
    const data = Buffer.from("hello");
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(0, 42);
    const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 10);
    const localPart = Buffer.concat([local, name, data]);
    eocd.writeUInt32LE(localPart.length, 16);
    const zip = Buffer.concat([localPart, central, name, eocd]);
    expect(readZipEntry(zip, (n) => n === "PK.txt")?.data.toString()).toBe("hello");
  });
});
