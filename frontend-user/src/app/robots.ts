import type { MetadataRoute } from "next";
import { env } from "@/config/env";

/**
 * PRD-02 3.1: block only /account/. /search, /delete-account, /unsubscribe and /credits stay crawlable on purpose:
 * they carry noindex, and Google never reads the noindex of a page robots.txt blocks.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/account/"] }],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
