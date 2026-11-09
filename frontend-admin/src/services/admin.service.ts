import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AddAdminInput, AdminPerson, PanelUsageWeek } from "@/types/admin";
import { ADMIN_SUPER_MAX } from "@/constants/roles";
import { delay, fail } from "./mock/delay";
import { admins, allRoles } from "./mock/people";
import { recordAudit } from "./mock/audit";
import { currentActor, int, nextId, seeded } from "./mock/helpers";

export type AdminPersonAction = "suspend" | "unsuspend" | "remove" | "force_password_reset" | "reset_2fa" | "reinvite";

const SELF_REFUSAL = "You cannot suspend or remove your own admin account.";
const LAST_SUPER_REFUSAL = "At least one active Super Admin is required.";

function activeSuperAdmins(excludeId?: string) {
  return admins.filter((a) => a.id !== excludeId && a.state === "active" && a.roleIds.includes("super_admin"));
}

function weekStart(weeksAgo: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - weeksAgo * 7);
  return d.toISOString().slice(0, 10);
}

/** Admin People (AP 4.11). */
export const adminService = {
  async list(): Promise<AdminPerson[]> {
    if (useMocks) return delay(admins);
    return api.get<AdminPerson[]>("/admin/people");
  },

  /** AP 12.4: panel usage per admin per week, built from the audit log; Super Admin only. */
  async panelUsage(weeksAgo: number): Promise<PanelUsageWeek> {
    if (useMocks) {
      const rand = seeded(97 + weeksAgo * 13);
      const roles = allRoles();
      const rows = admins
        .filter((a) => a.state !== "invited" && a.state !== "expired")
        .map((a) => {
          const decides = a.roleIds.some((r) => r === "content_moderator" || r === "super_admin" || r === "role-weekend");
          const actions = a.state === "removed" ? 0 : decides ? int(rand, 12, 140) : int(rand, 0, 30);
          return {
            adminId: a.id,
            adminName: a.name,
            roles: a.roleIds.map((r) => roles.find((x) => x.id === r)?.name ?? r).join(", "),
            actions,
            avgDecisionMinutes: decides && actions > 0 ? int(rand, 4, 90) : null,
            appealsOverturned: decides && actions > 0 ? int(rand, 0, 3) : 0,
          };
        })
        .sort((x, y) => y.actions - x.actions);
      return delay({ weekStart: weekStart(weeksAgo), rows });
    }
    return api.get<PanelUsageWeek>("/admin/people/usage", { query: { weeksAgo } });
  },

  async add(input: AddAdminInput): Promise<AdminPerson> {
    if (useMocks) {
      if (admins.some((a) => a.email.toLowerCase() === input.email.toLowerCase() && a.state !== "removed")) {
        return fail(409, "EMAIL_TAKEN", "An admin with this email already exists.");
      }
      if (input.roleIds.includes("super_admin") && activeSuperAdmins().length >= ADMIN_SUPER_MAX) {
        return fail(409, "SUPER_MAX", `There can be at most ${ADMIN_SUPER_MAX} active Super Admins.`);
      }
      const person: AdminPerson = { id: nextId("adm"), name: input.name, email: input.email, roleIds: input.roleIds, state: "invited", lastLoginAt: null, twoFactorOn: false, createdAt: new Date().toISOString() };
      admins.unshift(person);
      recordAudit({ action: "Admin added", target: `Admin ${person.id}`, newValue: input.roleIds.join(", ") });
      return delay(person);
    }
    return api.post<AdminPerson>("/admin/people", input);
  },

  async changeRoles(id: string, roleIds: string[]): Promise<AdminPerson> {
    if (useMocks) {
      const person = admins.find((a) => a.id === id);
      if (!person) return fail(404, "NOT_FOUND", "Admin not found.");
      const losingSuper = person.roleIds.includes("super_admin") && !roleIds.includes("super_admin");
      if (losingSuper && person.state === "active" && activeSuperAdmins(id).length === 0) return fail(409, "LAST_SUPER", LAST_SUPER_REFUSAL);
      const gainingSuper = !person.roleIds.includes("super_admin") && roleIds.includes("super_admin");
      if (gainingSuper && person.state === "active" && activeSuperAdmins().length >= ADMIN_SUPER_MAX) {
        return fail(409, "SUPER_MAX", `There can be at most ${ADMIN_SUPER_MAX} active Super Admins.`);
      }
      recordAudit({ action: "Admin roles changed", target: `Admin ${id}`, oldValue: person.roleIds.join(", "), newValue: roleIds.join(", "), note: "All sessions of this admin ended (AP 8.2)." });
      person.roleIds = roleIds;
      return delay(person);
    }
    return api.put<AdminPerson>(`/admin/people/${id}/roles`, { roleIds });
  },

  async act(id: string, action: AdminPersonAction): Promise<AdminPerson> {
    if (useMocks) {
      const person = admins.find((a) => a.id === id);
      if (!person) return fail(404, "NOT_FOUND", "Admin not found.");
      const self = currentActor().id === id;
      if ((action === "suspend" || action === "remove") && self) return fail(403, "SELF", SELF_REFUSAL);
      if (action === "remove" && person.roleIds.includes("super_admin") && person.state === "active" && activeSuperAdmins(id).length === 0) {
        return fail(409, "LAST_SUPER", LAST_SUPER_REFUSAL);
      }
      if (action === "suspend" && person.roleIds.includes("super_admin") && activeSuperAdmins(id).length === 0) {
        return fail(409, "LAST_SUPER", LAST_SUPER_REFUSAL);
      }
      if (action === "unsuspend" && person.roleIds.includes("super_admin") && activeSuperAdmins().length >= ADMIN_SUPER_MAX) {
        return fail(409, "SUPER_MAX", `There can be at most ${ADMIN_SUPER_MAX} active Super Admins.`);
      }
      const old = person.state;
      if (action === "suspend") person.state = "suspended";
      if (action === "unsuspend") person.state = "active";
      if (action === "remove") person.state = "removed";
      if (action === "reset_2fa") person.twoFactorOn = false;
      if (action === "reinvite") person.state = "invited";
      const labels: Record<AdminPersonAction, string> = {
        suspend: "Admin suspended",
        unsuspend: "Admin unsuspended",
        remove: "Admin removed",
        force_password_reset: "Password reset forced",
        reset_2fa: "2FA reset",
        reinvite: "Admin re-invited",
      };
      recordAudit({ action: labels[action], target: `Admin ${id}`, oldValue: old, newValue: person.state });
      return delay(person);
    }
    return api.post<AdminPerson>(`/admin/people/${id}/${action}`);
  },
};
