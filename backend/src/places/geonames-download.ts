/**
 * Downloads GeoNames dump files into memory (no temp files, no unzip tool needed on the host).
 * For chosen countries the per-country file (PK.zip, about 1 MB, every populated place) is used; for ALL, cities1000.zip.
 */
import { inflateRawSync } from "zlib";
import type { GeonamesTexts } from "./geonames-import";

export const GEONAMES_BASE = "https://download.geonames.org/export/dump/";

/** Reads one named entry out of a zip held in memory (stored or deflated; no zip64, which GeoNames files never need). */
export function readZipEntry(zip: Buffer, wanted: (name: string) => boolean): { name: string; data: Buffer } | null {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a zip file");
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad zip directory");
    const method = zip.readUInt16LE(p + 10);
    const compSize = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const commentLen = zip.readUInt16LE(p + 32);
    const localOffset = zip.readUInt32LE(p + 42);
    const name = zip.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted(name)) continue;
    const start = localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28);
    const raw = zip.subarray(start, start + compSize);
    if (method === 0) return { name, data: Buffer.from(raw) };
    if (method === 8) return { name, data: inflateRawSync(raw) };
    throw new Error(`Unsupported zip method ${method}`);
  }
  return null;
}

async function get(file: string): Promise<Buffer> {
  const res = await fetch(GEONAMES_BASE + file, { signal: AbortSignal.timeout(5 * 60_000) });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** `countries` empty = the worldwide cities1000 file; otherwise one per-country file per code, returned as one text. */
export async function downloadGeonames(countries: string[], log: (m: string) => void = () => undefined): Promise<GeonamesTexts & { populatedPlacesOnly: boolean }> {
  log("Downloading countryInfo.txt, admin1CodesASCII.txt, admin2Codes.txt ...");
  const countryInfo = (await get("countryInfo.txt")).toString("utf8");
  const admin1 = (await get("admin1CodesASCII.txt")).toString("utf8");
  const admin2 = (await get("admin2Codes.txt")).toString("utf8");
  if (!countries.length) {
    log("Downloading cities1000.zip ...");
    const e = readZipEntry(await get("cities1000.zip"), (n) => n === "cities1000.txt");
    if (!e) throw new Error("cities1000.txt not found in cities1000.zip");
    return { countryInfo, admin1, admin2, cities: e.data.toString("utf8"), populatedPlacesOnly: false };
  }
  const parts: string[] = [];
  for (const code of countries) {
    log(`Downloading ${code}.zip ...`);
    const e = readZipEntry(await get(`${code}.zip`), (n) => n === `${code}.txt`);
    if (!e) throw new Error(`${code}.txt not found in ${code}.zip`);
    parts.push(e.data.toString("utf8"));
  }
  return { countryInfo, admin1, admin2, cities: parts.join("\n"), populatedPlacesOnly: true };
}
