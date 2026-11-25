import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** A URL-safe random secret. Store only its sha256 hash. */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** A numeric code such as a 6-digit one-time code. */
export const randomCode = (digits = 6) => String(randomInt(0, 10 ** digits)).padStart(digits, "0");

export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Parses "15m", "30d", "12h", "90s" into milliseconds. */
export function durationToMs(value: string): number {
  const m = /^(\d+)\s*(ms|s|m|h|d)$/.exec(value.trim());
  if (!m) throw new Error(`Invalid duration "${value}". Use values like 15m, 12h or 30d.`);
  const n = Number(m[1]);
  return n * { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as "ms" | "s" | "m" | "h" | "d"];
}
