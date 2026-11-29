import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * Coarse route guard: no session cookie, no panel. Permission checks happen per page in <RequirePermission>,
 * and the API enforces every key again server-side.
 */
export function middleware(req: NextRequest) {
  // Only the flag written by the session proxy counts: a leftover demo cookie with another value must not trap a guest.
  const hasSession = req.cookies.get(SESSION_COOKIE)?.value === "1";
  const { pathname, search } = req.nextUrl;
  const isLogin = pathname === "/login" || pathname.startsWith("/invite/");

  if (!hasSession && !isLogin) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|icon.png|icon-mark.png|logo.png|logo-white.png).*)"],
};
