import { api, type Page } from "@/lib/api-client";
import type { AddAdminInput, AdminPerson, AdminRoleRef, AdminState, PanelUsageRow, PanelUsageWeek } from "@/types/admin";
import { roleDisplayName } from "./auth.service";

export type AdminPersonAction = "suspend" | "unsuspend" | "remove" | "force_password_reset" | "reset_2fa" | "reinvite";

/** Wire shape of /admin/people (backend/src/admin/admin-people.service.ts). */
interface AdminPersonDto {
  id: string;
  name: string;
  email: string;
  state: "INVITED" | "ACTIVE" | "LOCKED" | "SUSPENDED" | "REMOVED";
  roles: AdminRoleRef[];
  twoFactorEnabled: boolean;
  mustResetPassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

function toPerson(p: AdminPersonDto): AdminPerson {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    roleIds: p.roles.map((r) => r.id),
    roles: p.roles.map((r) => ({ ...r, name: r.name || roleDisplayName(r.key) })),
    state: p.state.toLowerCase() as AdminState,
    lastLoginAt: p.lastLoginAt,
    twoFactorOn: p.twoFactorEnabled,
    mustResetPassword: p.mustResetPassword,
    createdAt: p.createdAt,
  };
}

/** Path and body of each action. Every one needs a reason (client point 29); the API stores it in the audit row. */
const ACTION_PATH: Record<AdminPersonAction, string> = {
  suspend: "suspend",
  unsuspend: "activate",
  remove: "remove",
  force_password_reset: "force-password-reset",
  reset_2fa: "reset-2fa",
  reinvite: "reinvite",
};

const WEEK_MS = 7 * 86_400_000;

function weekStartOf(weeksAgo: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - weeksAgo * 7);
  return d;
}

/** Admin People (AP 4.11). */
export const adminService = {
  /**
   * Every admin person, newest first. The API pages at 100; a panel has a handful of admins (ADMIN_SUPER_MAX and a
   * small team), so the screen loads all pages in a few calls and does not page.
   */
  async list(): Promise<AdminPerson[]> {
    const rows: AdminPerson[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const res: Page<AdminPersonDto> = await api.page<AdminPersonDto>("/admin/people", { query: { page, limit: 100, sortBy: "createdAt", sortOrder: "desc" } });
      rows.push(...res.items.map(toPerson));
      if (page >= res.meta.totalPages) break;
    }
    return rows;
  },

  /**
   * AP 12.4: actions per admin per week, counted from the audit log (GET /audit-logs, one count per admin). The API does
   * not record decision times or overturned appeals per admin yet, so those two columns show "—" (NO BACKEND YET).
   */
  async panelUsage(weeksAgo: number): Promise<PanelUsageWeek> {
    const start = weekStartOf(weeksAgo);
    const end = new Date(start.getTime() + WEEK_MS);
    const people = (await adminService.list()).filter((p) => p.state !== "invited" && p.state !== "removed");
    const rows: PanelUsageRow[] = await Promise.all(
      people.map(async (p) => {
        const res = await api.page<unknown>("/audit-logs", { query: { actorId: p.id, actorType: "ADMIN", from: start.toISOString(), to: end.toISOString(), page: 1, limit: 1 } });
        return { adminId: p.id, adminName: p.name, roles: p.roles.map((r) => r.name).join(", "), actions: res.meta.total, avgDecisionMinutes: null, appealsOverturned: null };
      }),
    );
    rows.sort((a, b) => b.actions - a.actions);
    return { weekStart: start.toISOString().slice(0, 10), rows };
  },

  async add(input: AddAdminInput): Promise<AdminPerson> {
    return toPerson(await api.post<AdminPersonDto>("/admin/people", { name: input.name.trim(), email: input.email.trim(), roleIds: input.roleIds, reason: input.reason }));
  },

  async changeRoles(id: string, roleIds: string[], reason: string): Promise<AdminPerson> {
    return toPerson(await api.put<AdminPersonDto>(`/admin/people/${id}/roles`, { roleIds, reason }));
  },

  /** The API answers with a small result object, not the person: callers refetch the list. */
  async act(id: string, action: AdminPersonAction, reason: string): Promise<void> {
    await api.post<unknown>(`/admin/people/${id}/${ACTION_PATH[action]}`, { reason });
  },
};
