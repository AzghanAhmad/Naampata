import { NextResponse, type NextRequest } from "next/server";
import { AFFILIATE_CODE_PATTERN, CONSENT_REQUIRED_COUNTRIES, DEFAULT_AFFILIATE_SETTINGS, REFERRAL_COOKIE } from "@/constants/affiliate";
import { useMocks } from "@/config/env";
import { affiliateService } from "@/services/affiliate.service";

/**
 * Referral link (AF 3.2, 4.5, 6.2). Records the tap, sets the referral cookie for the whole domain, then sends the
 * visitor to the business landing page. A dead or malformed code lands on the same page with no cookie (AF 4.5).
 */
// TODO(spec): AF 4.5 describes a dedicated landing page (Sign up first, store buttons below); /business stands in for it.
const LANDING = "/business";

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = raw.toLowerCase();
  const res = NextResponse.redirect(new URL(LANDING, req.url), 302);
  res.headers.set("X-Robots-Tag", "noindex, nofollow"); // AF 4.5, AF 9.2
  res.headers.set("Cache-Control", "no-store");

  const settings = await affiliateService.settings().catch(() => DEFAULT_AFFILIATE_SETTINGS);
  if (!settings.enabled || !AFFILIATE_CODE_PATTERN.test(code)) return res;

  // Backend decides whether the code is live and counts the tap (AF 12.3); mock mode treats every well-formed code as live.
  if (!useMocks) {
    // TODO(spec): tap-recording endpoint is not defined; assumed POST /affiliate/taps returning { live: boolean }.
    const base = process.env.NEXT_PUBLIC_API_URL;
    const live = await fetch(`${base}/affiliate/taps`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) })
      .then((r) => (r.ok ? ((r.json() as Promise<{ live: boolean }>)) : { live: false }))
      .catch(() => ({ live: false }));
    if (!live.live) return res;
  }

  const country = (req.headers.get("x-vercel-ip-country") ?? req.headers.get("cf-ipcountry") ?? "").toUpperCase();
  if (CONSENT_REQUIRED_COUNTRIES.includes(country)) {
    // Not essential: wait for the banner. The code rides in the URL so the consent hook can store it (setReferralCookieAfterConsent).
    const url = new URL(LANDING, req.url);
    url.searchParams.set("ref", code);
    const pending = NextResponse.redirect(url, 302);
    pending.headers.set("X-Robots-Tag", "noindex, nofollow");
    pending.headers.set("Cache-Control", "no-store");
    return pending;
  }

  res.cookies.set(REFERRAL_COOKIE.name, code, {
    path: REFERRAL_COOKIE.path,
    maxAge: settings.linkDays * 86_400,
    sameSite: REFERRAL_COOKIE.sameSite,
    httpOnly: REFERRAL_COOKIE.httpOnly,
    secure: req.nextUrl.protocol === "https:",
    ...(REFERRAL_COOKIE.domain ? { domain: REFERRAL_COOKIE.domain } : {}),
  });
  return res;
}
