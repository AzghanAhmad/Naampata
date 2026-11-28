/**
 * Name of the "session present" cookie the middleware checks. It is set and cleared only by `authTokens` in
 * lib/api-client.ts when tokens are stored or dropped; it carries no secret and the API validates every call.
 */
export const SESSION_COOKIE = "naampata_admin_session";
