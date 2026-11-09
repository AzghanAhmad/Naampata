/** Only same-site relative paths are accepted, so a crafted link can't bounce users off-site. */
export function safeReturnTo(value: string | null | undefined, fallback = "/account") {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}
