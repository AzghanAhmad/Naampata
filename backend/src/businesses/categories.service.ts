import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ActorType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { shortCode, slugify } from "../common/utils/slug";
import type { Principal } from "../common/interfaces/principal";
import { CreateCategoryDto, UpdateCategoryDto } from "./dto/misc.dto";

export interface CategoryNode {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  sortOrder: number;
  children: CategoryNode[];
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** One query, tree built in memory: the category list is small and read on every search page. */
  async tree(): Promise<CategoryNode[]> {
    const rows = await this.prisma.businessCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, parentId: true, name: true, slug: true, sortOrder: true } });
    const nodes = new Map<string, CategoryNode>(rows.map((r) => [r.id, { ...r, children: [] }]));
    const roots: CategoryNode[] = [];
    for (const n of nodes.values()) {
      const parent = n.parentId ? nodes.get(n.parentId) : undefined;
      (parent ? parent.children : roots).push(n);
    }
    return roots;
  }

  /** The category plus all descendants, for "category" filters in search. */
  async descendantIds(categoryId: string): Promise<string[]> {
    const rows = await this.prisma.businessCategory.findMany({ select: { id: true, parentId: true } });
    const out = new Set([categoryId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of rows) {
        if (r.parentId && out.has(r.parentId) && !out.has(r.id)) {
          out.add(r.id);
          grew = true;
        }
      }
    }
    return [...out];
  }

  private async uniqueSlug(name: string) {
    const base = slugify(name);
    const taken = await this.prisma.businessCategory.findUnique({ where: { slug: base }, select: { id: true } });
    return taken ? `${base}-${shortCode(4)}` : base;
  }

  async create(admin: Principal, dto: CreateCategoryDto, ip?: string) {
    if (dto.parentId && !(await this.prisma.businessCategory.findUnique({ where: { id: dto.parentId }, select: { id: true } }))) throw new BadRequestException("Parent category not found.");
    const slug = await this.uniqueSlug(dto.name);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.businessCategory.create({ data: { name: dto.name.trim(), slug, parentId: dto.parentId ?? null, sortOrder: dto.sortOrder ?? 0 } });
      await this.audit.recordInTx(tx, { actorId: admin.id, actorType: ActorType.ADMIN, roleUsed: admin.roles[0], action: "CATEGORY_CREATED", resourceType: "BusinessCategory", resourceId: created.id, newValue: created, reason: dto.reason, ipAddress: ip });
      return created;
    });
  }

  async update(admin: Principal, id: string, dto: UpdateCategoryDto, ip?: string) {
    const old = await this.prisma.businessCategory.findUnique({ where: { id } });
    if (!old) throw new NotFoundException("Category not found.");
    if (dto.parentId) await this.assertNoCycle(id, dto.parentId);
    return this.prisma.$transaction(async (tx) => {
      // The slug is kept on rename so existing links keep working.
      const updated = await tx.businessCategory.update({ where: { id }, data: { name: dto.name?.trim(), parentId: dto.parentId, sortOrder: dto.sortOrder } });
      await this.audit.recordInTx(tx, { actorId: admin.id, actorType: ActorType.ADMIN, roleUsed: admin.roles[0], action: "CATEGORY_UPDATED", resourceType: "BusinessCategory", resourceId: id, oldValue: old, newValue: updated, reason: dto.reason, ipAddress: ip });
      return updated;
    });
  }

  private async assertNoCycle(id: string, parentId: string) {
    let cursor: string | null = parentId;
    for (let depth = 0; cursor && depth < 20; depth++) {
      if (cursor === id) throw new BadRequestException("A category cannot be placed under itself or its own child.");
      const parent: { parentId: string | null } | null = await this.prisma.businessCategory.findUnique({ where: { id: cursor }, select: { parentId: true } });
      if (!parent) throw new BadRequestException("Parent category not found.");
      cursor = parent.parentId;
    }
  }
}
