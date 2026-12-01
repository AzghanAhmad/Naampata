import { generateKeyPairSync, createSign } from "node:crypto";
import { verifyAppleIdentityToken } from "./apple-token";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1" };
const keys = async () => [jwk];

function sign(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: "RS256", kid: "k1" }) {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data = `${b(header)}.${b(payload)}`;
  return `${data}.${createSign("RSA-SHA256").update(data).sign(privateKey).toString("base64url")}`;
}
const good = { iss: "https://appleid.apple.com", aud: "com.example.web", exp: Math.floor(Date.now() / 1000) + 600, email: "x@privaterelay.appleid.com", email_verified: "true", sub: "001" };

describe("verifyAppleIdentityToken", () => {
  it("accepts a valid token", async () => {
    await expect(verifyAppleIdentityToken(sign(good), "com.example.web", keys)).resolves.toEqual({ email: good.email, sub: "001" });
  });
  it("rejects wrong audience, issuer, expiry, and missing email", async () => {
    for (const bad of [{ aud: "other" }, { iss: "https://evil.test" }, { exp: 1 }, { email: undefined }, { email_verified: "false" }]) {
      await expect(verifyAppleIdentityToken(sign({ ...good, ...bad }), "com.example.web", keys)).rejects.toThrow();
    }
  });
  it("rejects a tampered signature and an unknown key", async () => {
    const t = sign(good);
    const [h, , s] = t.split(".");
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...good, email: "a@b.c" })).toString("base64url")}.${s}`;
    await expect(verifyAppleIdentityToken(forged, "com.example.web", keys)).rejects.toThrow();
    await expect(verifyAppleIdentityToken(sign(good, { alg: "RS256", kid: "zzz" }), "com.example.web", keys)).rejects.toThrow();
  });
});
