/**
 * GeoNames importer (Rulebook 4.4.2.1): countries, regions (admin1), cities and district names into Country, Region, City.
 *
 *   npm run geonames:import -- --dir <folder>             reads countryInfo.txt, admin1CodesASCII.txt, admin2Codes.txt, cities1000.txt (or cities1000.zip)
 *   npm run geonames:import -- --download                 fetches the files from download.geonames.org into a temp folder first, then imports
 *   npm run geonames:import -- --download --dir <folder>  fetches into <folder>
 *   add --dry-run to count what would change without writing
 *   add --countries PK IN US GB (space or comma separated ISO codes) to import only those countries
 *
 * The import logic lives in src/places/geonames-import.ts (also run at boot by GEONAMES_AUTO_IMPORT). With --download and
 * --countries the per-country files (PK.zip, every town) are fetched; without --countries, cities1000.zip.
 *
 * Idempotent: rows are matched by GeoNames id; rows that already exist (seeded or bootstrapped) are matched by country +
 * name (+ region) and updated in place, so ids used by businesses stay valid. Nothing is deleted, and names, slugs and
 * radii of existing rows are never changed. Uses DATABASE_URL. Data: GeoNames, CC BY 4.0 (credited on the Credits page).
 */
import { execFileSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";
import { downloadGeonames } from "../src/places/geonames-download";
import { runGeonamesImport, type GeonamesTexts } from "../src/places/geonames-import";

const BASE = "https://download.geonames.org/export/dump/";
const FILES = ["countryInfo.txt", "admin1CodesASCII.txt", "admin2Codes.txt", "cities1000.zip"];

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/** Values after --countries up to the next flag: "--countries PK IN" or "--countries PK,IN". Empty = every country. */
function countryFilter(): Set<string> | null {
  const i = args.indexOf("--countries");
  if (i < 0) return null;
  const codes: string[] = [];
  for (const a of args.slice(i + 1)) {
    if (a.startsWith("--")) break;
    codes.push(...a.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean));
  }
  const bad = codes.filter((c) => !/^[A-Z]{2}$/.test(c));
  if (!codes.length || bad.length) {
    console.error(`--countries needs two-letter ISO codes, for example --countries PK IN US GB${bad.length ? ` (not valid: ${bad.join(", ")})` : ""}`);
    process.exit(1);
  }
  return new Set(codes);
}

async function download(dir: string) {
  mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    console.log(`Downloading ${BASE}${f} ...`);
    const res = await fetch(BASE + f);
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    writeFileSync(join(dir, f), Buffer.from(await res.arrayBuffer()));
  }
}

/** Unzips cities1000.zip with whatever the machine has: unzip, bsdtar (Windows 10+, macOS) or PowerShell. */
function unzip(zip: string, dir: string) {
  const attempts: [string, string[]][] = [
    ["unzip", ["-o", zip, "-d", dir]],
    ["tar", ["-xf", zip, "-C", dir]],
    ["powershell", ["-NoProfile", "-Command", `Expand-Archive -Force -LiteralPath '${zip}' -DestinationPath '${dir}'`]],
  ];
  for (const [cmd, a] of attempts) {
    try {
      execFileSync(cmd, a, { stdio: "ignore" });
      if (existsSync(join(dir, "cities1000.txt"))) return;
    } catch {
      /* try the next tool */
    }
  }
  throw new Error(`Could not unzip ${zip}. Extract cities1000.txt into ${dir} by hand and run again.`);
}

const read = (dir: string, name: string) => {
  const p = join(dir, name);
  if (!existsSync(p)) throw new Error(`Missing ${p}`);
  return readFileSync(p, "utf8");
};

async function main() {
  const dry = flag("dry-run");
  const only = countryFilter();
  let dir = opt("dir");
  let texts: (GeonamesTexts & { populatedPlacesOnly?: boolean }) | undefined;
  if (flag("download") && !dir) {
    texts = await downloadGeonames(only ? [...only] : [], console.log);
  } else if (flag("download")) {
    await download(dir as string);
  }
  if (!texts) {
    if (!dir) {
      console.error("Usage: npm run geonames:import -- --dir <folder> | --download [--dir <folder>] [--dry-run] [--countries PK IN US GB]");
      process.exit(1);
    }
    if (!existsSync(join(dir, "cities1000.txt")) && existsSync(join(dir, "cities1000.zip"))) unzip(join(dir, "cities1000.zip"), dir);
    texts = { countryInfo: read(dir, "countryInfo.txt"), admin1: read(dir, "admin1CodesASCII.txt"), admin2: read(dir, "admin2Codes.txt"), cities: read(dir, "cities1000.txt") };
  }
  const prisma = new PrismaClient();
  try {
    await runGeonamesImport(prisma, texts, { only, dry, populatedPlacesOnly: texts.populatedPlacesOnly, log: console.log });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
