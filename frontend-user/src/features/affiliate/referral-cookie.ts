import { AFFILIATE_CODE_PATTERN, REFERRAL_COOKIE } from "@/constants/affiliate";

/** Browser-side half of the referral cookie (AF 6.2). The server half lives in app/r/[code]/route.ts. */

export function referralCookieAttributes(linkDays: number, hostname?: string) {
  const parts = [`Path=${REFERRAL_COOKIE.path}`, `Max-Age=${linkDays * 86_400}`, `SameSite=${REFERRAL_COOKIE.sameSite}`];
  // Domain only when configured and not localhost, so every sub-domain can read it (AF5).
  if (REFERRAL_COOKIE.domain && hostname !== "localhost") parts.push(`Domain=${REFERRAL_COOKIE.domain}`);
  if (typeof location !== "undefined" && location.protocol === "https:") parts.push("Secure");
  return parts.join("; ");
}

/** The sign-up screen calls this to attach the code when the account is created (AF 6.2). Returns null when absent. */
export function readReferralCode(): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${REFERRAL_COOKIE.name}=`));
  const v = hit?.slice(REFERRAL_COOKIE.name.length + 1) ?? "";
  return AFFILIATE_CODE_PATTERN.test(v) ? v : null;
}

/**
 * Consent hook for the cookie banner. Call it with the visitor's choice; when they accept non-essential cookies
 * it stores the code that /r/[code] left in the URL as `?ref=` (consent-required countries only). Newest link wins (AF 6.2.1).
 * Returns true when the cookie was set. A visitor who refuses is simply not recorded.
 */
export function setReferralCookieAfterConsent(accepted: boolean, linkDays: number): boolean {
  if (!accepted || typeof window === "undefined") return false;
  const code = new URLSearchParams(window.location.search).get("ref");
  if (!code || !AFFILIATE_CODE_PATTERN.test(code)) return false;
  document.cookie = `${REFERRAL_COOKIE.name}=${code}; ${referralCookieAttributes(linkDays, window.location.hostname)}`;
  return true;
}
