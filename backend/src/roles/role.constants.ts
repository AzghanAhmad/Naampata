/** Custom roles can never hold the CSAM key (AP 2.3, Rulebook 14.11). It exists only on the built-in CSAM Reviewer role. */
export const FORBIDDEN_CUSTOM_PERMISSION = /csam/i;

export const ROLE_NAME_MAX = 40;
export const DEFAULT_ADMIN_ROLES_MAX = 20;
