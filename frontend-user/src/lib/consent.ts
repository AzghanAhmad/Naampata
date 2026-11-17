import { CHOICE_COOKIE_DAYS, COOKIE_NAMES, SITE_COOKIES } from "@/constants/cookies";
import { REFERRAL_COOKIE } from "@/constants/affiliate";

export type CookieChoice = "essential" | "all";

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

export function writeCookie(name: string, value: string, days: number, domain = "") {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${Math.round(days * 86400)}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}${domain ? `; Domain=${domain}` : ""}`;
}

export function deleteCookie(name: string, domain = "") {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${domain ? `; Domain=${domain}` : ""}`;
}

export function readCookieChoice(): CookieChoice | null {
  const v = readCookie(COOKIE_NAMES.choice);
  return v === "essential" || v === "all" ? v : null;
}

/** Switching non-essential cookies off removes the two that exist (BL 3.19.4, B21). */
function clearNonEssential() {
  for (const c of SITE_COOKIES) if (!c.essential) deleteCookie(c.name, c.name === REFERRAL_COOKIE.name ? REFERRAL_COOKIE.domain : "");
}

export function saveCookieChoice(choice: CookieChoice) {
  writeCookie(COOKIE_NAMES.choice, choice, CHOICE_COOKIE_DAYS);
  if (choice === "essential") clearNonEssential();
  window.dispatchEvent(new Event("naampata:cookie-choice"));
}

/**
 * Whether the referral and counting cookies may be set (BL 3.19.3, B20). Browser only.
 * TODO(spec): where no banner is required (visitor region, BL 3.19.1) the answer should be true until switched off;
 * the banner is shown everywhere for now, so only an explicit yes counts.
 */
export function canSetNonEssentialCookies(): boolean {
  return readCookieChoice() === "all";
}
