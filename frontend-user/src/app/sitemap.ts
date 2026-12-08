import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/constants/site-url";
import { listingService } from "@/services/listing.service";
import { LEGAL_PAGES } from "@/constants/legal";

/**
 * TODO(spec): PRD-02 calls for /sitemap.xml as an index of listing and browse sitemaps. At scale this
 * becomes generateSitemaps() chunks fed by the API; a single file is enough while the API is mocked.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics = ["/", "/offers", "/events", "/auctions", "/opportunities", "/business", "/about", "/contact", "/how-it-works", "/faqs", "/affiliate", ...LEGAL_PAGES.filter((p) => p.published).map((p) => `/${p.slug}`)];
  const listings = await listingService.allPublicPaths();
  return [
    ...statics.map((path) => ({ url: absoluteUrl(path) })),
    ...listings.map((l) => ({ url: absoluteUrl(l.path), lastModified: l.updatedAt })),
  ];
}
