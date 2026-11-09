"use client";

import { useAnyPermission } from "@/hooks/use-permission";
import type { PermissionKey } from "@/types/permission";
import { NoAccess } from "./no-access";

/** Page-level guard. Gates by permission keys only, never by role name (AP 1.4). */
export function RequirePermission({
  permission,
  anyOf,
  children,
}: {
  permission?: PermissionKey;
  anyOf?: PermissionKey[];
  children: React.ReactNode;
}) {
  const keys = anyOf ?? (permission ? [permission] : []);
  const allowed = useAnyPermission(keys);
  return allowed ? <>{children}</> : <NoAccess />;
}
