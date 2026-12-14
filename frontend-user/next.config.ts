import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const apiUrl = (() => {
  try { return process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL) : null; } catch { return null; }
})();
const apiOrigin = apiUrl?.origin ?? "";
// TS 6.10 CSP. Next.js needs inline scripts for hydration data, hence 'unsafe-inline' (nonces are a later hardening step).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://maps.googleapis.com https://maps.gstatic.com https://challenges.cloudflare.com https://accounts.google.com https://appleid.cdn-apple.com`,
  `img-src 'self' data: blob:${apiOrigin ? ` ${apiOrigin}` : ""} https://picsum.photos https:${isDev ? " http://localhost:* http://127.0.0.1:*" : ""} https://*.googleapis.com https://*.gstatic.com https://tile.openstreetmap.org`,
  "frame-src https://www.google.com https://maps.google.com https://challenges.cloudflare.com https://accounts.google.com https://appleid.apple.com",
  ["connect-src 'self'", apiOrigin, "https://maps.googleapis.com", "https://maps.gstatic.com", "https://accounts.google.com", "https://appleid.apple.com", isDev ? "ws:" : ""].filter(Boolean).join(" "),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    // Demo photos come from a third-party placeholder host that is slow to answer the optimizer; the browser loads them directly instead.
    // The optimizer refuses to fetch from a private address, so a local API (uploads on localhost) is loaded directly too.
    unoptimized: (process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock") === "mock" || ["localhost", "127.0.0.1"].includes(apiUrl?.hostname ?? ""),
    remotePatterns: [
      // Mock imagery only. Production photos come from the public storage area through Cloudflare (TS 4.5.1).
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
      // Photos stored on Cloudinary.
      { protocol: "https", hostname: "res.cloudinary.com" },
      // Photos uploaded through the API (POST /uploads) are served from the API's own /uploads path.
      ...(apiUrl ? [{ protocol: apiUrl.protocol.replace(":", "") as "http" | "https", hostname: apiUrl.hostname, port: apiUrl.port, pathname: "/uploads/**" }] : []),
    ],
  },
  // PRD-02 4.2.1: two fixed addresses that are never pages; permanent (301) into the Business Terms.
  async redirects() {
    return [
      { source: "/refunds", destination: "/business-terms#paying", permanent: true },
      { source: "/dpa", destination: "/business-terms#customer-data", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // TS 6.10: no framing, no sniffing, strict referrer. CSP is set at the edge once script origins are final (TODO(spec): list Google Maps/Sign-In origins first). HTTP-to-HTTPS and www redirects live in Cloudflare (PRD-02 3.6).
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // PRD-03/TS 6.10: HTTPS only; location is asked for only by the page that needs it (PRD-02 2.3.2).
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
