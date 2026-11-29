import { NextResponse, type NextRequest } from "next/server";
import { deletedListingPaths } from "@/services/mock/deleted-paths";
import { AUTH_ROUTES, PROTECTED_PREFIX, SESSION_COOKIE } from "@/constants/auth";

const GONE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>This listing is gone</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;text-align:center"><h1>This listing is gone</h1><p>It was removed and won't be coming back.</p><p><a href="/">Back to NAAMPATA</a></p></body></html>`;
const LISTING_PATH = /^\/[a-z]{2}\/[^/]+\/[^/]+-[a-z0-9]{4}$/;

/**
 * Routing-layer guard. It only checks that a session cookie exists; the API validates the session
 * and authorises every call. Business-owner access is confirmed by the account area's guard,
 * which knows whether the account owns a listing.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // BL 3.16.5 / 13.77: App Router pages cannot return 410, so it is answered here.
  // TODO(spec): production reads deleted listing paths from the API or edge cache, not this mock set.
  if (LISTING_PATH.test(pathname) && deletedListingPaths.has(pathname)) {
    return new NextResponse(GONE_HTML, { status: 410, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
  }
  // Only the flag written by the session proxy counts: a leftover demo cookie with another value must not trap a guest.
  const hasSession = req.cookies.get(SESSION_COOKIE)?.value === "1";

  if (pathname.startsWith(PROTECTED_PREFIX) && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    // AL 5.2: no session just shows the Sign-in screen with "Please sign in".
    url.search = `?returnTo=${encodeURIComponent(pathname + search)}&reason=session`;
    return NextResponse.redirect(url);
  }

  // AL 3.3 step 2: a browser that holds a session is already signed in.
  if (hasSession && AUTH_ROUTES.includes(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/account";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/login", "/register", "/:cc([a-z]{2})/:city/:slug"],
};
