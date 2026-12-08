import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ActorType, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { slugify } from "../common/utils/slug";
import type { Principal } from "../common/interfaces/principal";
import { haversineKm } from "../search/geo";
import { PERMISSIONS } from "../common/constants/permissions";
import { CreateAreaDto, CreateCityDto, CreateCountryDto, CreateRegionDto, PlacesQueryDto, UpdateAreaDto, UpdateCityDto, UpdateCountryDto, UpdateRegionDto } from "./dto/places.dto";

const SUPER_ADMIN = "SUPER_ADMIN";
const CITY_SORT = ["name", "createdAt"] as const;

const citySelect = {
  id: true,
  countryCode: true,
  regionId: true,
  name: true,
  slug: true,
  latitude: true,
  longitude: true,
  radiusKm: true,
  timeZone: true,
  radiusIsManual: true,
  hidden: true,
  population: true,
  districtName: true,
  region: { select: { id: true, name: true } },
} satisfies Prisma.CitySelect;

/** City, region, country and area data. Reads are public; writes need places.manage and leave an audit row with old and new values. */
@Injectable()
export class PlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---- public reads --------------------------------------------------------------------------------------------

  countries() {
    return this.prisma.country.findMany({ orderBy: { name: "asc" }, select: { code: true, name: true, slug: true } });
  }

  async regions(code: string, q?: string) {
    const countryCode = code.toUpperCase();
    await this.requireCountry(countryCode);
    const text = q?.trim();
    return this.prisma.region.findMany({
      where: { countryCode, ...(text ? { OR: [{ name: { contains: text, mode: "insensitive" } }, { asciiName: { contains: text, mode: "insensitive" } }] } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      take: 500,
    });
  }

  /**
   * Cities of a country for the place dialog (Rulebook 4.11.4): most populous first, each with its region name.
   * With a search text, names that START with it come first, then the rest (alternate and ASCII names count too).
   * `region` is a region id or a region name; `regionId` is the older spelling of the same filter.
   */
  async cities(code: string, q: PlacesQueryDto) {
    const countryCode = code.toUpperCase();
    await this.requireCountry(countryCode);
    const regionId = await this.resolveRegion(countryCode, q.regionId ?? q.region);
    if (regionId === null) return paginated([], 0, q);
    const base: Prisma.CityWhereInput = { countryCode, hidden: false, ...(regionId ? { regionId } : {}), ...(q.slug ? { slug: q.slug } : {}) };
    const text = q.q?.trim();
    const byPop: Prisma.CityOrderByWithRelationInput[] = q.sortBy ? [orderByOf({ sortBy: q.sortBy, sortOrder: q.sortOrder }, CITY_SORT, "name")] : [{ population: { sort: "desc", nulls: "last" } }, { name: "asc" }];
    if (!text) {
      const [rows, total] = await this.prisma.$transaction([this.prisma.city.findMany({ where: base, orderBy: byPop, select: citySelect, ...pageArgs(q) }), this.prisma.city.count({ where: base })]);
      return paginated(rows, total, q);
    }
    const starts: Prisma.CityWhereInput = { ...base, OR: [{ name: { startsWith: text, mode: "insensitive" } }, { asciiName: { startsWith: text, mode: "insensitive" } }] };
    const contains: Prisma.CityWhereInput = {
      ...base,
      NOT: starts.OR,
      OR: [{ name: { contains: text, mode: "insensitive" } }, { asciiName: { contains: text, mode: "insensitive" } }, { alternateNames: { contains: text, mode: "insensitive" } }],
    };
    const { skip, take } = pageArgs(q);
    const [nStart, nRest] = await this.prisma.$transaction([this.prisma.city.count({ where: starts }), this.prisma.city.count({ where: contains })]);
    const first = skip < nStart ? await this.prisma.city.findMany({ where: starts, orderBy: byPop, select: citySelect, skip, take: Math.min(take, nStart - skip) }) : [];
    const need = take - first.length;
    const second = need > 0 ? await this.prisma.city.findMany({ where: contains, orderBy: byPop, select: citySelect, skip: Math.max(0, skip - nStart), take: need }) : [];
    return paginated([...first, ...second], nStart + nRest, q);
  }

  /** A region id or name inside the country -> its id; undefined when no filter was asked; null when asked but unknown. */
  private async resolveRegion(countryCode: string, value?: string): Promise<string | undefined | null> {
    const v = value?.trim();
    if (!v) return undefined;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) return v;
    const r = await this.prisma.region.findFirst({ where: { countryCode, name: { equals: v, mode: "insensitive" } }, select: { id: true } });
    return r?.id ?? null;
  }

  async city(id: string, principal?: Principal) {
    const city = await this.prisma.city.findUnique({ where: { id }, select: citySelect });
    const canSeeHidden = principal?.type === "ADMIN" && principal.permissions.includes(PERMISSIONS.PLACES_MANAGE);
    if (!city || (city.hidden && !canSeeHidden)) throw new NotFoundException("City not found.");
    return city;
  }

  /**
   * The stored city nearest to a point, or null when none is close enough. A city counts when the point is inside its
   * own radius; otherwise the nearest city within 150 km is used (people live in suburbs). Nothing is geocoded or stored.
   */
  async nearestCity(lat: number, lng: number) {
    const dLat = 150 / 111;
    const dLng = dLat / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
    const rows = await this.prisma.city.findMany({
      where: { hidden: false, latitude: { gte: lat - dLat, lte: lat + dLat }, longitude: { gte: lng - dLng, lte: lng + dLng } },
      select: citySelect,
    });
    let best: { city: (typeof rows)[number]; km: number; inside: boolean } | null = null;
    for (const city of rows) {
      if (city.latitude == null || city.longitude == null) continue;
      const km = haversineKm(lat, lng, city.latitude, city.longitude);
      const inside = km <= (city.radiusKm ?? 25);
      if (!best || (inside && !best.inside) || (inside === best.inside && km < best.km)) best = { city, km, inside };
    }
    return best ? best.city : null;
  }

  async areas(cityId: string, q: PlacesQueryDto) {
    const where: Prisma.AreaWhereInput = { cityId, hidden: false, name: q.q?.trim() ? { contains: q.q.trim(), mode: "insensitive" } : undefined };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.area.findMany({ where, orderBy: { name: "asc" }, select: { id: true, cityId: true, name: true }, ...pageArgs(q) }),
      this.prisma.area.count({ where }),
    ]);
    return paginated(rows, total, q);
  }

  // ---- admin writes --------------------------------------------------------------------------------------------

  async createCountry(admin: Principal, dto: CreateCountryDto, ip?: string) {
    const code = dto.code.toUpperCase();
    if (await this.prisma.country.findUnique({ where: { code }, select: { code: true } })) throw new ConflictException("That country already exists.");
    const slug = slugify(dto.name);
    if (await this.prisma.country.findUnique({ where: { slug }, select: { code: true } })) throw new ConflictException("A country with that name already exists.");
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.country.create({ data: { code, name: dto.name.trim(), slug } });
      await this.log(tx, admin, "COUNTRY_CREATED", "Country", code, undefined, created, ip);
      return created;
    });
  }

  async updateCountry(admin: Principal, code: string, dto: UpdateCountryDto, ip?: string) {
    const countryCode = code.toUpperCase();
    const old = await this.requireCountry(countryCode);
    const affectedListings = await this.prisma.businessLocation.count({ where: { countryCode } });
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.country.update({ where: { code: countryCode }, data: { name: dto.name.trim() } });
      await this.log(tx, admin, "COUNTRY_UPDATED", "Country", countryCode, old, updated, ip, { affectedListings });
      return { ...updated, affectedListings };
    });
  }

  async createRegion(admin: Principal, dto: CreateRegionDto, ip?: string) {
    const countryCode = dto.countryCode.toUpperCase();
    await this.requireCountry(countryCode);
    if (await this.prisma.region.findUnique({ where: { countryCode_name: { countryCode, name: dto.name.trim() } }, select: { id: true } })) throw new ConflictException("That region already exists.");
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.region.create({ data: { countryCode, name: dto.name.trim() } });
      await this.log(tx, admin, "REGION_CREATED", "Region", created.id, undefined, created, ip);
      return created;
    });
  }

  async updateRegion(admin: Principal, id: string, dto: UpdateRegionDto, ip?: string) {
    const old = await this.prisma.region.findUnique({ where: { id } });
    if (!old) throw new NotFoundException("Region not found.");
    const affectedListings = await this.prisma.businessLocation.count({ where: { city: { regionId: id } } });
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.region.update({ where: { id }, data: { name: dto.name.trim() } });
      await this.log(tx, admin, "REGION_UPDATED", "Region", id, old, updated, ip, { affectedListings });
      return { ...updated, affectedListings };
    });
  }

  async createCity(admin: Principal, dto: CreateCityDto, ip?: string) {
    const countryCode = dto.countryCode.toUpperCase();
    await this.requireCountry(countryCode);
    await this.assertRegion(dto.regionId, countryCode);
    const slug = slugify(dto.name);
    if (await this.prisma.city.findUnique({ where: { countryCode_slug: { countryCode, slug } }, select: { id: true } })) throw new ConflictException("A city with that name already exists in this country.");
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.city.create({
        data: { countryCode, regionId: dto.regionId ?? null, name: dto.name.trim(), slug, latitude: dto.latitude ?? null, longitude: dto.longitude ?? null, radiusKm: dto.radiusKm ?? null, timeZone: dto.timeZone ?? null, radiusIsManual: dto.radiusKm !== undefined },
        select: citySelect,
      });
      await this.log(tx, admin, "CITY_CREATED", "City", created.id, undefined, created, ip);
      return created;
    });
  }

  /** The city slug never changes after creation, so public addresses built from it stay valid. */
  async updateCity(admin: Principal, id: string, dto: UpdateCityDto, ip?: string) {
    if (dto.hidden !== undefined && !admin.roles.includes(SUPER_ADMIN)) throw new ForbiddenException("Only a Super Admin can hide or show a city.");
    const old = await this.prisma.city.findUnique({ where: { id }, select: citySelect });
    if (!old) throw new NotFoundException("City not found.");
    await this.assertRegion(dto.regionId, old.countryCode);
    const affectedListings = await this.prisma.businessLocation.count({ where: { cityId: id } });
    const data: Prisma.CityUncheckedUpdateInput = {
      name: dto.name?.trim(),
      regionId: dto.regionId,
      radiusKm: dto.radiusKm,
      // Setting a radius by hand marks it manual unless the caller says otherwise.
      radiusIsManual: dto.radiusIsManual ?? (dto.radiusKm !== undefined ? true : undefined),
      hidden: dto.hidden,
    };
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.city.update({ where: { id }, data, select: citySelect });
      await this.log(tx, admin, "CITY_UPDATED", "City", id, old, updated, ip, { affectedListings });
      return { ...updated, affectedListings };
    });
  }

  async createArea(admin: Principal, dto: CreateAreaDto, ip?: string) {
    if (!(await this.prisma.city.findUnique({ where: { id: dto.cityId }, select: { id: true } }))) throw new BadRequestException("That city does not exist.");
    if (await this.prisma.area.findUnique({ where: { cityId_name: { cityId: dto.cityId, name: dto.name.trim() } }, select: { id: true } })) throw new ConflictException("That area already exists in this city.");
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.area.create({ data: { cityId: dto.cityId, name: dto.name.trim() } });
      await this.log(tx, admin, "AREA_CREATED", "Area", created.id, undefined, created, ip);
      return created;
    });
  }

  async updateArea(admin: Principal, id: string, dto: UpdateAreaDto, ip?: string) {
    const old = await this.prisma.area.findUnique({ where: { id } });
    if (!old) throw new NotFoundException("Area not found.");
    const affectedListings = await this.prisma.businessLocation.count({ where: { cityId: old.cityId, area: old.name } });
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.area.update({ where: { id }, data: { name: dto.name?.trim(), hidden: dto.hidden } });
      await this.log(tx, admin, "AREA_UPDATED", "Area", id, old, updated, ip, { affectedListings });
      return { ...updated, affectedListings };
    });
  }

  // ---- helpers -------------------------------------------------------------------------------------------------

  private async requireCountry(code: string) {
    const country = await this.prisma.country.findUnique({ where: { code } });
    if (!country) throw new NotFoundException("Country not found.");
    return country;
  }

  private async assertRegion(regionId: string | undefined, countryCode: string) {
    if (!regionId) return;
    const region = await this.prisma.region.findUnique({ where: { id: regionId }, select: { countryCode: true } });
    if (!region || region.countryCode !== countryCode) throw new BadRequestException("That region does not belong to this country.");
  }

  private log(tx: Prisma.TransactionClient, admin: Principal, action: string, resourceType: string, resourceId: string, oldValue: unknown, newValue: unknown, ip?: string, metadata?: Record<string, unknown>) {
    return this.audit.recordInTx(tx, { actorId: admin.id, actorType: ActorType.ADMIN, roleUsed: admin.roles[0] ?? null, action, resourceType, resourceId, oldValue, newValue, metadata, ipAddress: ip });
  }
}
