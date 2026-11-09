/** Account limits a Super Admin may override for one account (S 11.1.1; names from Rulebook 7.8). */
export const OVERRIDABLE_LIMITS = [
  "SEARCHES_PER_MINUTE_ACCOUNT",
  "REPORTS_PER_DAY",
  "APPEALS_PER_DAY",
  "REQUESTS_PER_DAY_FREE",
  "REQUESTS_PER_DAY_PAID",
  "IMAGE_UPLOADS_PER_HOUR",
  "CHAT_MESSAGES_PER_MINUTE",
  "CHAT_NEW_PER_DAY",
  "IDENTICAL_TEXT_PER_DAY",
  "PIN_MAP_LOADS_PER_DAY",
] as const;
