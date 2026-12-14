import { resolvePublicSiteUrl } from "./configuration";

describe("resolvePublicSiteUrl", () => {
  it("prefers PUBLIC_SITE_URL over FRONTEND_USER_URL and trims a trailing slash", () => {
    expect(resolvePublicSiteUrl({ PUBLIC_SITE_URL: "https://naampata.com/", FRONTEND_USER_URL: "https://x.up.railway.app", NODE_ENV: "production" })).toBe("https://naampata.com");
  });
  it("defaults to https://naampata.com in production, never the hosting address", () => {
    expect(resolvePublicSiteUrl({ NODE_ENV: "production", FRONTEND_USER_URL: "https://naampata-user-production.up.railway.app" })).toBe("https://naampata.com");
  });
  it("defaults to localhost outside production", () => {
    expect(resolvePublicSiteUrl({ NODE_ENV: "development" })).toBe("http://localhost:3000");
  });
});
