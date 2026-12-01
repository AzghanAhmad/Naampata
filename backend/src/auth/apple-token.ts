import { createPublicKey, createVerify, type JsonWebKey } from "node:crypto";

const APPLE_ISS = "https://appleid.apple.com";
const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

type AppleJwk = JsonWebKey & { kid?: string };
export type AppleClaims = { email: string; sub: string };

let cache: { keys: AppleJwk[]; at: number } | null = null;

async function fetchAppleKeys(): Promise<AppleJwk[]> {
  if (cache && Date.now() - cache.at < 3_600_000) return cache.keys;
  const res = await fetch(APPLE_KEYS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`apple keys ${res.status}`);
  const body = (await res.json()) as { keys?: AppleJwk[] };
  cache = { keys: body.keys ?? [], at: Date.now() };
  return cache.keys;
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;

/**
 * Verifies a Sign in with Apple identity token (RS256 JWT) against Apple's published keys.
 * Throws when the signature, issuer, audience, expiry or email is not right. `getKeys` is injectable for tests.
 */
export async function verifyAppleIdentityToken(token: string, clientId: string, getKeys: () => Promise<AppleJwk[]> = fetchAppleKeys, now = Date.now()): Promise<AppleClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("malformed token");
  const header = decode(parts[0]);
  const payload = decode(parts[1]);
  if (header.alg !== "RS256") throw new Error("bad alg");

  const jwk = (await getKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("unknown key");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  if (!verifier.verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"))) throw new Error("bad signature");

  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (payload.iss !== APPLE_ISS) throw new Error("bad issuer");
  if (!aud.includes(clientId)) throw new Error("bad audience");
  if (typeof payload.exp !== "number" || payload.exp * 1000 < now) throw new Error("expired");
  if (typeof payload.email !== "string" || !payload.email) throw new Error("no email");
  if (payload.email_verified !== true && payload.email_verified !== "true") throw new Error("email not verified");
  return { email: payload.email, sub: String(payload.sub ?? "") };
}
