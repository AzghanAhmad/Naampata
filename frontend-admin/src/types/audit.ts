export interface AuditRow {
  id: string;
  at: string;
  /** The actor's ID as stored by the API; empty for system actions. */
  adminId: string;
  /** The admin's name when the viewer may read the admin list, otherwise a short ID. */
  adminName: string;
  roleUsed: string;
  action: string;
  /** Readable action, e.g. "Item opened (investigation access)". */
  actionLabel?: string;
  /** Resource type and ID, e.g. "AdminUser 93964b53-...". */
  target: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  note?: string;
}

export interface AuditFilters {
  actorType?: "ADMIN" | "USER" | "SYSTEM";
  /** An exact actor ID (UUID); text that is not an ID is ignored. */
  actorId?: string;
  /** Part of the action name, e.g. ADMIN_LOGIN. */
  action?: string;
  /** Exact resource type, e.g. AdminUser or Business. */
  resourceType?: string;
  /** Dates (YYYY-MM-DD), inclusive. */
  from?: string;
  to?: string;
}
