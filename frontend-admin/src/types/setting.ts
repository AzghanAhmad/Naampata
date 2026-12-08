export interface SettingVersion {
  version: number;
  value: string;
  changedBy: string;
  changedAt: string;
  /** Why it was changed, when the person said. */
  reason?: string;
}

/** The API groups settings by area (admin, queues, appeals ...); "fixed" is the original mock-only group. */
export type SettingGroup = string;

export interface PlatformSetting {
  key: string;
  description: string;
  value: string;
  unit: string;
  /** Rulebook 7.8 table the name comes from: 7.8.1 shared, 7.8.3 admin, 7.8.4 fixed (no admin may change it). */
  group: SettingGroup;
  /** Rule the value governs, as listed beside the name in Rulebook 7.8. */
  source: string;
  whoMayChange: string;
  /** A money value: a change emails every Super Admin (AP 10.1, AP 8.4). */
  money?: boolean;
  /** Edited in its own editor instead of the value dialog (e.g. a list or the reason lists). */
  editorHref?: string;
  lastChangedBy: string;
  lastChangedAt: string;
  version: number;
  /** Live items a change would touch; drives the >100 second confirmation (Rulebook 1.4.6). */
  affectedLiveItems: number;
  /** Loaded on demand (GET /settings/:key) for the version drawer; the list does not carry it. */
  versions?: SettingVersion[];
  /** The value as the API holds it: a number, or a list of text values. Decides how a new value is parsed. */
  raw?: number | string[] | boolean;
  /** True while the setting still runs on its launch value (never changed). */
  isDefault?: boolean;
}

/** What a preview of a change says (PATCH /settings/:key?preview=true): nothing is saved. */
export interface SettingPreview {
  oldValue: string;
  newValue: string;
  affectedItems: number;
}

export type ListId =
  | "banned-words"
  | "regulated-products"
  | "link-domains"
  | "disposable-email-domains"
  | "not-a-product"
  | "synonyms"
  | "product-suggestions"
  | "business-languages"
  | "photo-exceptions"
  | "business-categories"
  | "product-categories"
  | "item-categories"
  | "opportunity-types"
  | "auction-categories";

export interface ListEntry {
  id: string;
  value: string;
  addedBy: string;
  addedAt: string;
}

export interface EditableList {
  id: ListId;
  name: string;
  description: string;
  specRef: string;
  entries: ListEntry[];
}

export interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  updatedAt: string;
  updatedBy: string;
}

export interface LegalPage {
  id: string;
  title: string;
  path: string;
  version: number;
  publishedAt: string;
  lastChange: "material" | "small";
  body: string;
  /** /affiliate-policy stays reserved and unpublished (PRD-02 4.2). */
  reserved?: boolean;
  history: { version: number; publishedAt: string; change: "material" | "small"; by: string }[];
}

/** ADMIN_REASON_LISTS (AP 4.4): one fixed reason list per action, Super Admin may edit. */
export interface ReasonList {
  id: string;
  label: string;
  reasons: string[];
}

export interface EmergencyState {
  chatPaused: boolean;
  adminLoginsPaused: boolean;
  marketingPaused: boolean;
  /** Paused by the spam-complaint brake (Rulebook 8.12.6) rather than by hand. */
  marketingPausedByBrake: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

export type EmergencySwitch = "chat" | "admin_logins" | "marketing";
