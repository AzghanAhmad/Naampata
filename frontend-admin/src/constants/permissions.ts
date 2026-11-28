/**
 * The permission catalogue itself comes from GET /permissions (the API is the source of truth).
 * Only the display labels of its groups live here; a group the API adds later falls back to its own name.
 */
const GROUP_LABELS: Record<string, string> = {
  users: "Accounts",
  businesses: "Businesses",
  listings: "Listings",
  reviews: "Reviews",
  reports: "Reports",
  appeals: "Appeals",
  support: "Support",
  analytics: "Analytics",
  audit: "Audit log",
  alerts: "Alerts",
  marketing: "Marketing email",
  places: "Places",
  settings: "Platform settings",
  admin: "Admin people and roles",
};

export function permissionGroupLabel(group: string): string {
  return GROUP_LABELS[group] ?? group.charAt(0).toUpperCase() + group.slice(1);
}

/** Keys that are never offered in the custom role editor (AP 2.3). The API refuses them as well. */
export function isNeverInCustomRole(key: string): boolean {
  return /csam/i.test(key);
}
