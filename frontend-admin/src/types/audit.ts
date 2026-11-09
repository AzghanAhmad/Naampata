export interface AuditRow {
  id: string;
  at: string;
  adminId: string;
  adminName: string;
  roleUsed: string;
  action: string;
  target: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  note?: string;
}

export interface AuditFilters {
  admin?: string;
  action?: string;
  target?: string;
  from?: string;
  to?: string;
}
