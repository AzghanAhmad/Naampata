import { createHmac } from "crypto";
import { safeEqual } from "../common/utils/crypto";

const sign = (secret: string, userId: string) => createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("base64url");

/** One-click unsubscribe token: the user id plus an HMAC of it. It carries no other data and needs no login. */
export function signUnsubscribeToken(secret: string, userId: string): string {
  return `${Buffer.from(userId).toString("base64url")}.${sign(secret, userId)}`;
}

/** Returns the user id when the signature is valid, otherwise null. */
export function verifyUnsubscribeToken(secret: string, token: string): string | null {
  const [idPart, mac, ...rest] = token.split(".");
  if (!idPart || !mac || rest.length) return null;
  const userId = Buffer.from(idPart, "base64url").toString();
  return safeEqual(mac, sign(secret, userId)) ? userId : null;
}
