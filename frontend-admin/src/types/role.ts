import type { PermissionKey } from "./permission";

export type BuiltInRoleId = "super_admin" | "content_moderator" | "list_manager" | "csam_reviewer" | "support_agent" | "affiliate_manager";

export type RoleState = "active" | "retired";

export interface Role {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  /** Built-in roles have no state (AP 5.4); custom roles are Active or Retired. */
  state: RoleState;
  permissions: PermissionKey[];
  holderIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RoleInput {
  name: string;
  description: string;
  permissions: PermissionKey[];
}
