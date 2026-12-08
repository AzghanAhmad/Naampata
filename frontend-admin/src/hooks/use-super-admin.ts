"use client";

import { useSessionStore } from "@/stores/session.store";
import { SUPER_ADMIN_ROLE_KEY } from "@/constants/roles";

/**
 * True for a Super Admin. A few actions are Super Admin only by the spec (move a pin, correct a category, add or remove days),
 * and no permission key stands for that. The API enforces it too; this only decides whether the buttons show.
 */
export function useIsSuperAdmin(): boolean {
  return useSessionStore((s) => s.session?.roleIds.includes(SUPER_ADMIN_ROLE_KEY) ?? false);
}
