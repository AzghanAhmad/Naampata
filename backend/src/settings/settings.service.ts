import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { paginated } from "../common/utils/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { ListSettingsQueryDto } from "./dto/settings.dto";
import { SETTING_REGISTRY, SettingDef, validateSettingValue } from "./settings.registry";

const CACHE_MS = 30_000;

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly cache = new Map<string, { value: unknown; at: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** For other modules: the current value, else the registry launch value, else the fallback. Never throws. */
  async get<T>(key: string, fallback: T): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
    try {
      const row = await this.prisma.platformSetting.findUnique({ where: { key } });
      const value = row ? row.value : (SETTING_REGISTRY.get(key)?.default ?? fallback);
      this.cache.set(key, { value, at: Date.now() });
      return value as T;
    } catch (e) {
      this.logger.warn(`Reading setting ${key} failed, using fallback: ${(e as Error).message}`);
      return (SETTING_REGISTRY.get(key)?.default as T | undefined) ?? fallback;
    }
  }

  async list(query: ListSettingsQueryDto) {
    const rows = await this.prisma.platformSetting.findMany();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const search = query.search?.trim().toLowerCase();
    let items = [...SETTING_REGISTRY.values()]
      .filter((d) => (!query.group || d.group === query.group) && (!search || d.key.toLowerCase().includes(search)))
      .map((d) => this.view(d, byKey.get(d.key)));
    const dir = query.sortOrder === "desc" ? -1 : 1;
    const sortKey = query.sortBy === "updatedAt" || query.sortBy === "version" || query.sortBy === "group" ? query.sortBy : "name";
    items = items.sort((a, b) => {
      const x = a[sortKey as keyof typeof a];
      const y = b[sortKey as keyof typeof b];
      return (x === y ? 0 : (x ?? 0) > (y ?? 0) ? 1 : -1) * (query.sortBy ? dir : 1);
    });
    const start = (query.page - 1) * query.limit;
    return paginated(items.slice(start, start + query.limit), items.length, query);
  }

  async getOne(key: string) {
    const def = this.def(key);
    const row = await this.prisma.platformSetting.findUnique({ where: { key } });
    const versions = row
      ? await this.prisma.settingVersion.findMany({
          where: { key },
          orderBy: { version: "desc" },
          select: { version: true, value: true, reason: true, createdAt: true, changedBy: { select: { id: true, name: true } } },
        })
      : [];
    return { ...this.view(def, row ?? undefined), versions };
  }

  async update(principal: Principal, key: string, rawValue: unknown, opts: { preview?: boolean; reason?: string }, client?: ClientInfoValue) {
    const def = this.def(key);
    const checked = validateSettingValue(def, rawValue);
    if (!checked.ok) throw new BadRequestException(checked.message);

    if (opts.preview) {
      const row = await this.prisma.platformSetting.findUnique({ where: { key } });
      return { key, oldValue: row ? row.value : def.default, newValue: checked.value, affectedItems: 0, preview: true };
    }
    return this.writeNewVersion(principal, def, checked.value, { reason: opts.reason, action: "SETTING_UPDATED" }, client);
  }

  /** Restoring never rewinds history: it saves the old value as the next version. */
  async restore(principal: Principal, key: string, version: number, reason: string | undefined, client?: ClientInfoValue) {
    const def = this.def(key);
    const old = await this.prisma.settingVersion.findUnique({ where: { key_version: { key, version } } });
    if (!old) throw new NotFoundException(`Version ${version} of ${key} does not exist.`);
    const checked = validateSettingValue(def, old.value);
    if (!checked.ok) throw new BadRequestException(`That version no longer fits the allowed values. ${checked.message}`);
    return this.writeNewVersion(principal, def, checked.value, { reason: reason ?? `Restored version ${version}`, action: "SETTING_RESTORED", restoredFrom: version }, client);
  }

  private async writeNewVersion(
    principal: Principal,
    def: SettingDef,
    value: number | string[] | boolean,
    opts: { reason?: string; action: string; restoredFrom?: number },
    client?: ClientInfoValue,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      let row = await tx.platformSetting.findUnique({ where: { key: def.key } });
      if (!row) {
        // First change of a setting that still runs on its launch value: record that value as version 1.
        row = await tx.platformSetting.create({ data: { key: def.key, value: def.default as Prisma.InputJsonValue, unit: def.unit ?? null, description: def.description, version: 1 } });
        await tx.settingVersion.create({ data: { key: def.key, version: 1, value: def.default as Prisma.InputJsonValue, reason: "Launch value" } });
      }
      const next = row.version + 1;
      const updated = await tx.platformSetting.update({ where: { key: def.key }, data: { value: value as Prisma.InputJsonValue, version: next } });
      await tx.settingVersion.create({ data: { key: def.key, version: next, value: value as Prisma.InputJsonValue, changedById: principal.id, reason: opts.reason ?? null } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: opts.action,
        resourceType: "PlatformSetting",
        resourceId: def.key,
        oldValue: { value: row.value, version: row.version },
        newValue: { value, version: next },
        reason: opts.reason ?? null,
        metadata: opts.restoredFrom ? { restoredFrom: opts.restoredFrom } : undefined,
      });
      return { row: updated, old: row };
    });
    this.cache.delete(def.key);
    return { ...this.view(def, result.row), previousVersion: result.old.version, previousValue: result.old.value };
  }

  private def(key: string) {
    const def = SETTING_REGISTRY.get(key);
    if (!def) throw new NotFoundException(`There is no setting named ${key}.`);
    return def;
  }

  private view(def: SettingDef, row?: { value: unknown; unit: string | null; version: number; updatedAt: Date }) {
    return {
      name: def.key,
      group: def.group,
      description: def.description,
      value: row ? row.value : def.default,
      unit: row?.unit ?? def.unit ?? null,
      version: row ? row.version : 1,
      updatedAt: row ? row.updatedAt : null,
      isDefault: !row,
    };
  }
}
