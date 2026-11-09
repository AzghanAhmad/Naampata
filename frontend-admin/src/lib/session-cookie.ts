/** Cookie the middleware checks. The real API sets an HttpOnly cookie; the mock sets this readable one. */
export const SESSION_COOKIE = "naampata_admin_session";

/** ADMIN_SESSION_HOURS = 12 (AP 6.3). */
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

export function setMockSessionCookie(adminId: string) {
  document.cookie = `${SESSION_COOKIE}=mock-${adminId}; path=/; max-age=${SESSION_MAX_AGE_SECONDS}; SameSite=Strict`;
}

export function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; SameSite=Strict`;
}
