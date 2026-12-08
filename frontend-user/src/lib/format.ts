import { formatPhoneDisplay } from "./phone";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const compactFmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const formatCompact = (n: number) => compactFmt.format(n);
export const formatNumber = (n: number) => n.toLocaleString("en");

export function formatRelative(iso: string, now = Date.now()) {
  const diff = Math.round((now - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return formatDate(iso);
}

export function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(amount);
}

/** Display form of a stored number (BL 4.7.1); the stored value and tel: links never change. */
export function formatPhone(e164: string, defaultIso?: string) {
  return formatPhoneDisplay(e164, defaultIso);
}

export function resultCount(total?: number) {
  if (total === undefined) return "";
  return total > 500 ? "500+" : total.toLocaleString("en");
}

/** "1 save", "2 saves", "1.2K saves": the word follows the real count, not the shortened text. */
export function countLabel(n: number, one: string, many = `${one}s`) {
  return `${formatCompact(n)} ${n === 1 ? one : many}`;
}
