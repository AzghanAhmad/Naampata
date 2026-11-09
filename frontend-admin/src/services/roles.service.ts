import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { Role, RoleInput } from "@/types/role";
import { ADMIN_ROLES_MAX } from "@/constants/roles";
import { PERMISSION_BY_KEY } from "@/constants/permissions";
import { delay, fail } from "./mock/delay";
import { admins, allRoles, customRoles } from "./mock/people";
import { recordAudit } from "./mock/audit";
import { nextId } from "./mock/helpers";

function validate(input: RoleInput, ignoreId?: string): string | null {
  const name = input.name.trim().toLowerCase();
  if (allRoles().some((r) => r.id !== ignoreId && r.name.toLowerCase() === name)) return "A role with this name already exists.";
  // AP 2.3: a custom role can never hold the CSAM key.
  if (input.permissions.some((k) => PERMISSION_BY_KEY[k].neverInCustomRole)) return "This permission cannot be part of a custom role.";
  if (input.permissions.length === 0) return "Tick at least one permission.";
  return null;
}

/** Roles (AP 4.12). */
export const rolesService = {
  async list(): Promise<Role[]> {
    if (useMocks) return delay(allRoles());
    return api.get<Role[]>("/admin/roles");
  },

  async get(id: string): Promise<Role> {
    if (useMocks) {
      const role = allRoles().find((r) => r.id === id);
      return role ? delay(role) : fail(404, "NOT_FOUND", "Role not found.");
    }
    return api.get<Role>(`/admin/roles/${id}`);
  },

  async create(input: RoleInput): Promise<Role> {
    if (useMocks) {
      if (customRoles.length >= ADMIN_ROLES_MAX) return fail(409, "ROLES_MAX", `There can be at most ${ADMIN_ROLES_MAX} custom roles.`);
      const error = validate(input);
      if (error) return fail(422, "INVALID", error);
      const role: Role = { id: nextId("role"), name: input.name.trim(), description: input.description, builtIn: false, state: "active", permissions: input.permissions, holderIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      customRoles.push(role);
      recordAudit({ action: "Role created", target: `Role ${role.name}`, newValue: input.permissions.join(", ") });
      return delay(role);
    }
    return api.post<Role>("/admin/roles", input);
  },

  /** Editing changes the role for every holder at once and ends their sessions (AP 4.12). */
  async update(id: string, input: RoleInput): Promise<Role> {
    if (useMocks) {
      const role = customRoles.find((r) => r.id === id);
      if (!role) return fail(403, "BUILT_IN", "Built-in roles are not editable.");
      const error = validate(input, id);
      if (error) return fail(422, "INVALID", error);
      recordAudit({ action: "Role edited", target: `Role ${role.name}`, oldValue: role.permissions.join(", "), newValue: input.permissions.join(", "), note: "Holders' sessions ended." });
      Object.assign(role, { name: input.name.trim(), description: input.description, permissions: input.permissions, updatedAt: new Date().toISOString() });
      return delay(role);
    }
    return api.put<Role>(`/admin/roles/${id}`, input);
  },

  async setState(id: string, state: "active" | "retired"): Promise<Role> {
    if (useMocks) {
      const role = customRoles.find((r) => r.id === id);
      if (!role) return fail(403, "BUILT_IN", "Built-in roles have no state.");
      if (state === "retired") {
        const holders = admins.filter((a) => a.roleIds.includes(id) && a.state !== "removed");
        if (holders.length > 0) {
          return fail(409, "HAS_HOLDERS", `This role is still held by: ${holders.map((h) => h.name).join(", ")}. Change their roles first.`);
        }
      }
      role.state = state;
      recordAudit({ action: state === "retired" ? "Role retired" : "Role reactivated", target: `Role ${role.name}` });
      return delay(role);
    }
    return api.post<Role>(`/admin/roles/${id}/${state === "retired" ? "retire" : "activate"}`);
  },
};
