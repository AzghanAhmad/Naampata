import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { downloadGeonames } from "./geonames-download";
import { runGeonamesImport } from "./geonames-import";

const LOCK_KEY = 8_421_001; // arbitrary app-wide advisory lock id for this job
const START_DELAY_MS = 20_000;
/** Worldwide (ALL) counts as loaded once this many regions exist. */
const ALL_REGION_THRESHOLD = 1000;

/** GEONAMES_AUTO_IMPORT: "" / unset = "PK"; "off"/"false"/"none" = disabled; "ALL" = cities1000; else comma separated ISO codes. */
export function parseAutoImportSetting(raw: string | undefined): { all: boolean; countries: string[] } | null {
  const v = (raw ?? "PK").trim();
  if (!v) return { all: false, countries: ["PK"] };
  if (/^(off|false|none|0|no)$/i.test(v)) return null;
  if (/^all$/i.test(v)) return { all: true, countries: [] };
  const countries = [...new Set(v.split(/[\s,]+/).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))];
  return countries.length ? { all: false, countries } : null;
}

/**
 * Loads GeoNames regions and every town of the chosen countries into the database by itself after the app is up
 * (Rulebook 4.4.2.1, 4.11.4). Runs in the background, takes a Postgres advisory lock so two instances never import
 * together, never crashes the app (logs and retries on the next start) and does nothing once the countries have regions.
 */
@Injectable()
export class GeonamesAutoImportService implements OnApplicationBootstrap {
  private readonly log = new Logger(GeonamesAutoImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === "test" || process.env.JEST_WORKER_ID) return;
    const setting = parseAutoImportSetting(process.env.GEONAMES_AUTO_IMPORT);
    if (!setting) return;
    // Not awaited and delayed: the app is listening before any download starts.
    const t = setTimeout(() => void this.run(setting).catch((e) => this.log.error(`GeoNames import failed, will retry on next start: ${e instanceof Error ? e.message : String(e)}`)), START_DELAY_MS);
    t.unref?.();
  }

  async run(setting: { all: boolean; countries: string[] }) {
    const missing = await this.countriesNeedingImport(setting);
    if (!missing) return;
    // The lock lives in an open transaction (a pooled connection cannot be trusted to unlock a session lock); the import uses other connections.
    await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK_KEY}) AS ok`;
        if (!rows[0]?.ok) {
          this.log.log("GeoNames import already running on another instance; skipping.");
          return;
        }
        // Re-check under the lock: the other instance may have just finished.
        if (!(await this.countriesNeedingImport(setting))) return;
        const label = setting.all ? "ALL (cities1000)" : missing.join(", ");
        this.log.log(`GeoNames import starting for ${label}.`);
        const data = await downloadGeonames(setting.all ? [] : missing, (m) => this.log.log(m));
        const r = await runGeonamesImport(this.prisma, data, { only: setting.all ? null : new Set(missing), populatedPlacesOnly: data.populatedPlacesOnly, log: (m) => this.log.log(m) });
        this.log.log(`GeoNames import done: ${r.regions.created} regions and ${r.cities.created} cities added, ${r.cities.updated} cities updated.`);
      },
      { timeout: 60 * 60_000, maxWait: 10_000 },
    );
  }

  /** The countries still without regions (or true for ALL when the region table is small); empty/false when nothing to do. */
  private async countriesNeedingImport(setting: { all: boolean; countries: string[] }): Promise<string[] | false> {
    if (setting.all) return (await this.prisma.region.count()) < ALL_REGION_THRESHOLD ? ["ALL"] : false;
    const missing: string[] = [];
    for (const code of setting.countries) if ((await this.prisma.region.count({ where: { countryCode: code } })) === 0) missing.push(code);
    return missing.length ? missing : false;
  }
}
