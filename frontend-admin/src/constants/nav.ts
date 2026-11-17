import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Eye,
  FileText,
  Gavel,
  HandCoins,
  Hourglass,
  House,
  Inbox,
  KeyRound,
  Link2Off,
  ListChecks,
  Mail,
  MapPinned,
  Package,
  ScrollText,
  Settings2,
  ShieldAlert,
  ShieldBan,
  UserCog,
  UserRoundSearch,
  Wallet,
  Users,
  EyeOff,
  SearchCode,
} from "lucide-react";
import type { PermissionKey } from "@/types/permission";
import type { QueueCounts } from "@/types/moderation";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The item shows when the admin holds ANY of these keys. */
  anyOf: PermissionKey[];
  badge?: keyof QueueCounts | "tickets" | "alerts";
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    label: "Overview",
    items: [
      { label: "Home", href: "/", icon: House, anyOf: ["VIEW_REVIEW_QUEUE", "MANAGE_SUPPORT", "VIEW_REPORTS", "VIEW_DIGEST", "MANAGE_PLACES"] },
      { label: "Alerts", href: "/alerts", icon: Bell, anyOf: ["ACK_ALERTS", "VIEW_DIGEST", "VIEW_AFFILIATES"], badge: "alerts" },
    ],
  },
  {
    label: "Moderation",
    items: [
      { label: "Review Queue", href: "/queues/review", icon: ClipboardList, anyOf: ["VIEW_REVIEW_QUEUE"], badge: "review" },
      { label: "Appeals", href: "/queues/appeals", icon: Gavel, anyOf: ["VIEW_REVIEW_QUEUE", "DECIDE_AFFILIATE_APPEAL"], badge: "appeals" },
      { label: "Ban Confirmations", href: "/queues/bans", icon: ShieldBan, anyOf: ["VIEW_REVIEW_QUEUE"], badge: "bans" },
      { label: "Held Items", href: "/queues/held", icon: Hourglass, anyOf: ["VIEW_REVIEW_QUEUE"], badge: "held" },
      { label: "Dead Links", href: "/queues/dead-links", icon: Link2Off, anyOf: ["VIEW_REVIEW_QUEUE"], badge: "deadLinks" },
      { label: "Rule-Hidden", href: "/queues/rule-hidden", icon: EyeOff, anyOf: ["VIEW_REVIEW_QUEUE"], badge: "ruleHidden" },
      { label: "Watch List", href: "/queues/watch", icon: Eye, anyOf: ["VIEW_REVIEW_QUEUE"] },
      { label: "CSAM Queue", href: "/queues/csam", icon: ShieldAlert, anyOf: ["VIEW_CSAM"], badge: "csam" },
    ],
  },
  {
    label: "Management",
    items: [
      { label: "Accounts", href: "/accounts", icon: Users, anyOf: ["INVESTIGATE"] },
      { label: "Listings", href: "/listings", icon: Building2, anyOf: ["INVESTIGATE"] },
      { label: "Items", href: "/items", icon: Package, anyOf: ["INVESTIGATE"] },
    ],
  },
  {
    label: "Affiliates",
    items: [
      { label: "Affiliates", href: "/affiliates", icon: HandCoins, anyOf: ["VIEW_AFFILIATES"] },
      { label: "Payouts", href: "/affiliates/payouts", icon: Wallet, anyOf: ["VIEW_AFFILIATES"] },
      { label: "Watch list", href: "/affiliates/watch", icon: UserRoundSearch, anyOf: ["VIEW_AFFILIATES"] },
    ],
  },
  {
    label: "Support",
    items: [{ label: "Support Inbox", href: "/support", icon: Inbox, anyOf: ["MANAGE_SUPPORT"], badge: "tickets" }],
  },
  {
    label: "Configuration",
    items: [
      { label: "Platform Settings", href: "/settings", icon: Settings2, anyOf: ["MANAGE_SETTINGS", "EDIT_TEMPLATES", "PUBLISH_LEGAL_PAGE", "MANAGE_AFFILIATE_SETTINGS"] },
      { label: "Lists", href: "/lists", icon: ListChecks, anyOf: ["MANAGE_LISTS", "MANAGE_PRODUCT_SUGGESTIONS", "MANAGE_LANGUAGES", "MANAGE_PHOTO_EXCEPTIONS", "MANAGE_CATEGORIES"] },
      { label: "Places", href: "/places", icon: MapPinned, anyOf: ["MANAGE_PLACES"] },
      { label: "Search & maps", href: "/system", icon: SearchCode, anyOf: ["REBUILD_SEARCH_INDEX", "CLEAR_SEARCH_CACHE", "OVERRIDE_RATE_LIMIT", "HIDE_CITY_AND_MAP_KEYS"] },
      { label: "Admin People", href: "/people", icon: UserCog, anyOf: ["MANAGE_ADMIN_PEOPLE"] },
      { label: "Roles", href: "/roles", icon: KeyRound, anyOf: ["MANAGE_ROLES"] },
    ],
  },
  {
    label: "Marketing",
    items: [{ label: "Marketing Email", href: "/marketing", icon: Mail, anyOf: ["MANAGE_MARKETING_EMAIL"] }],
  },
  {
    label: "Insights",
    items: [
      { label: "Reports", href: "/reports", icon: FileText, anyOf: ["VIEW_REPORTS"] },
      { label: "Analytics", href: "/analytics", icon: BarChart3, anyOf: ["VIEW_REPORTS"] },
    ],
  },
  {
    label: "Security",
    items: [{ label: "Audit Log", href: "/audit", icon: ScrollText, anyOf: ["VIEW_AUDIT_LOG"] }],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((s) => s.items);

/** First page an admin can open; used after sign-in (a CSAM Reviewer lands on the CSAM Queue). */
export function firstAllowedHref(held: PermissionKey[]): string {
  const item = ALL_NAV_ITEMS.find((i) => i.anyOf.some((k) => held.includes(k)));
  return item?.href ?? "/no-access";
}

export const NAV_ICON_FALLBACK = AlertTriangle;
