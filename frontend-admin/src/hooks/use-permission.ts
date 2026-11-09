"use client";

import { useSessionStore, effectivePermissions } from "@/stores/session.store";
import type { PermissionKey } from "@/types/permission";

export function usePermissions(): PermissionKey[] {
  return useSessionStore((s) => effectivePermissions(s));
}

/** True when the signed-in admin holds the key. Never check role names (AP 1.4). */
export function usePermission(key: PermissionKey): boolean {
  return usePermissions().includes(key);
}

export function useAnyPermission(keys: readonly PermissionKey[]): boolean {
  const held = usePermissions();
  return keys.length === 0 || keys.some((k) => held.includes(k));
}
