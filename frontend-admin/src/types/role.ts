export type RoleState = "active" | "retired";

export interface Role {
  id: string;
  /** Stable key from the API, e.g. SUPER_ADMIN or CUSTOM_WEEKEND_MODERATOR. */
  key: string;
  name: string;
  description: string;
  builtIn: boolean;
  /** Retired roles are not listed by the API, so every role the screens see is active (AP 5.4). */
  state: RoleState;
  /** Permission keys. Only loaded with the role's detail; the list carries `permissionCount`. */
  permissions: string[];
  permissionCount: number;
  /** How many admins hold the role. */
  holderCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleInput {
  name: string;
  description: string;
  permissions: string[];
}

/** One row of GET /permissions. */
export interface CataloguePermission {
  key: string;
  description: string;
}

export interface PermissionGroup {
  group: string;
  permissions: CataloguePermission[];
}
