import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/constants/site-url";

/**
 * PRD-02 3.1: block only private areas. /search, /delete-account, /unsubscribe and /credits stay crawlable on purpose:
 * they carry noindex, and Google never reads the noindex of a page robots.txt blocks.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/account/", "/api/", "/admin/", "/r/"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
