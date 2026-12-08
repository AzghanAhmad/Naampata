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
  Phone,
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
  Tag,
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
import { BACKEND_PERMISSION_KEYS, type PermissionKey } from "@/types/permission";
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
      { label: "Home", href: "/", icon: House, anyOf: BACKEND_PERMISSION_KEYS.filter((k) => k !== "csam.review") },
      { label: "Alerts", href: "/alerts", icon: Bell, anyOf: ["alerts.read"], badge: "alerts" },
    ],
  },
  {
    label: "Moderation",
    items: [
      { label: "Review Queue", href: "/queues/review", icon: ClipboardList, anyOf: ["review.read", "report.read"], badge: "review" },
      { label: "Appeals", href: "/queues/appeals", icon: Gavel, anyOf: ["appeal.read"], badge: "appeals" },
      { label: "Ban Confirmations", href: "/queues/bans", icon: ShieldBan, anyOf: ["review.read", "report.read"], badge: "bans" },
      { label: "Held Items", href: "/queues/held", icon: Hourglass, anyOf: ["review.read", "report.read"], badge: "held" },
      { label: "Reported Numbers", href: "/queues/numbers", icon: Phone, anyOf: ["report.read"] },
      { label: "Dead Links", href: "/queues/dead-links", icon: Link2Off, anyOf: ["review.read", "report.read"], badge: "deadLinks" },
      { label: "Rule-Hidden", href: "/queues/rule-hidden", icon: EyeOff, anyOf: ["review.read", "report.read"], badge: "ruleHidden" },
      { label: "Watch List", href: "/queues/watch", icon: Eye, anyOf: ["review.read", "report.read"] },
      { label: "CSAM Queue", href: "/queues/csam", icon: ShieldAlert, anyOf: ["csam.review"], badge: "csam" },
    ],
  },
  {
    label: "Management",
    items: [
      { label: "Accounts", href: "/accounts", icon: Users, anyOf: ["user.read"] },
      { label: "Listings", href: "/listings", icon: Building2, anyOf: ["listing.read"] },
      { label: "Offers", href: "/offers", icon: Tag, anyOf: ["listing.read"] },
      { label: "Items", href: "/items", icon: Package, anyOf: ["listing.read"] },
    ],
  },
  {
    label: "Affiliates",
    items: [
      { label: "Affiliates", href: "/affiliates", icon: HandCoins, anyOf: ["affiliate.read"] },
      { label: "Payouts", href: "/affiliates/payouts", icon: Wallet, anyOf: ["affiliate.read"] },
      { label: "Watch list", href: "/affiliates/watch", icon: UserRoundSearch, anyOf: ["affiliate.read"] },
    ],
  },
  {
    label: "Support",
    items: [{ label: "Support Inbox", href: "/support", icon: Inbox, anyOf: ["support.read"], badge: "tickets" }],
  },
  {
    label: "Configuration",
    items: [
      { label: "Platform Settings", href: "/settings", icon: Settings2, anyOf: ["settings.read", "settings.manage"] },
      { label: "Lists", href: "/lists", icon: ListChecks, anyOf: ["settings.manage"] },
      { label: "Places", href: "/places", icon: MapPinned, anyOf: ["places.manage"] },
      { label: "Search & maps", href: "/system", icon: SearchCode, anyOf: ["settings.manage"] },
      { label: "Admin People", href: "/people", icon: UserCog, anyOf: ["admin.manage"] },
      { label: "Roles", href: "/roles", icon: KeyRound, anyOf: ["roles.read"] },
    ],
  },
  {
    label: "Marketing",
    items: [{ label: "Marketing Email", href: "/marketing", icon: Mail, anyOf: ["marketing.manage"] }],
  },
  {
    label: "Insights",
    items: [
      { label: "Reports", href: "/reports", icon: FileText, anyOf: ["analytics.read"] },
      { label: "Analytics", href: "/analytics", icon: BarChart3, anyOf: ["analytics.read"] },
    ],
  },
  {
    label: "Security",
    items: [{ label: "Audit Log", href: "/audit", icon: ScrollText, anyOf: ["audit.read"] }],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((s) => s.items);

/** First page an admin can open; used after sign-in (a CSAM Reviewer lands on the CSAM Queue). */
export function firstAllowedHref(held: PermissionKey[]): string {
  const item = ALL_NAV_ITEMS.find((i) => i.anyOf.some((k) => held.includes(k)));
  return item?.href ?? "/no-access";
}

export const NAV_ICON_FALLBACK = AlertTriangle;
