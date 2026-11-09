"use client";

import { useAnyPermission } from "@/hooks/use-permission";
import type { PermissionKey } from "@/types/permission";

/** Renders children only when the admin holds the key (or any of `anyOf`). */
export function Can({
  permission,
  anyOf,
  fallback = null,
  children,
}: {
  permission?: PermissionKey;
  anyOf?: PermissionKey[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}) {
  const keys = anyOf ?? (permission ? [permission] : []);
  return useAnyPermission(keys) ? <>{children}</> : <>{fallback}</>;
}
