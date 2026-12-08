import { api, ApiError } from "@/lib/api-client";
import type { PermissionGroup, Role, RoleInput } from "@/types/role";

/** Wire shapes of /roles (backend/src/roles/roles.service.ts). */
interface RoleListDto {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionCount: number;
  holderCount: number;
  createdAt: string;
  updatedAt: string;
}

interface RolePermissionsDto {
  roleId: string;
  roleKey: string;
  isSystem: boolean;
  permissions: { key: string; group: string; description: string }[];
}

interface CatalogueDto {
  total: number;
  groups: PermissionGroup[];
}

function toRole(r: RoleListDto, permissions: string[] = []): Role {
  return {
    id: r.id,
    key: r.key,
    name: r.name,
    description: r.description ?? "",
    builtIn: r.isSystem,
    state: "active",
    permissions,
    permissionCount: r.permissionCount,
    holderCount: r.holderCount,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Roles (AP 4.12). Built-in roles are read-only; retired roles are not listed by the API. */
export const rolesService = {
  async list(): Promise<Role[]> {
    return (await api.get<RoleListDto[]>("/roles")).map((r) => toRole(r));
  },

  /** The API has no single-role call: the list row plus the role's permission keys. */
  async get(id: string): Promise<Role> {
    const [list, perms] = await Promise.all([api.get<RoleListDto[]>("/roles"), api.get<RolePermissionsDto>(`/roles/${id}/permissions`)]);
    const row = list.find((r) => r.id === id);
    if (!row) throw new ApiError(404, "NOT_FOUND", "Role not found.");
    return toRole(row, perms.permissions.map((p) => p.key));
  },

  /** The master list of permissions, grouped (GET /permissions). The roles screen offers exactly these. */
  async catalogue(): Promise<PermissionGroup[]> {
    return (await api.get<CatalogueDto>("/permissions")).groups;
  },

  async create(input: RoleInput, reason: string): Promise<Role> {
    const created = await api.post<{ id: string; key: string; name: string; description: string | null; isSystem: boolean; permissions: string[] }>("/roles", {
      name: input.name.trim(),
      description: input.description.trim() || undefined,
      permissions: input.permissions,
      reason,
    });
    const now = new Date().toISOString();
    return { id: created.id, key: created.key, name: created.name, description: created.description ?? "", builtIn: false, state: "active", permissions: created.permissions, permissionCount: created.permissions.length, holderCount: 0, createdAt: now, updatedAt: now };
  },

  /**
   * Editing changes the role for every holder at once and ends their sessions (AP 4.12). Name and description are one
   * call and the permission set another; the permission call is made last so a refused name leaves the keys alone.
   */
  async update(id: string, input: RoleInput, current: Role, reason: string): Promise<Role> {
    const nameChanged = input.name.trim() !== current.name || input.description.trim() !== current.description;
    if (nameChanged) await api.patch<unknown>(`/roles/${id}`, { name: input.name.trim(), description: input.description.trim(), reason });
    const sameKeys = input.permissions.length === current.permissions.length && input.permissions.every((k) => current.permissions.includes(k));
    if (!sameKeys) await api.put<unknown>(`/roles/${id}/permissions`, { permissions: input.permissions, reason });
    return rolesService.get(id);
  },

  /** DELETE retires a custom role; the API refuses while any admin still holds it (409 with who holds it). */
  async retire(id: string, reason: string): Promise<void> {
    await api.delete<unknown>(`/roles/${id}`, { body: { reason } });
  },
};
