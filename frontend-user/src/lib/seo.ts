import type { Metadata } from "next";
import { absoluteUrl } from "@/constants/site-url";

/** PRD-02 3.4: a page with no photo of its own is shared with the standard NAAMPATA image. */
export const DEFAULT_SHARE_IMAGE = () => absoluteUrl("/opengraph-image");

/** An absolute share image: the page's own photo when it has one, the standard image otherwise. Never empty. */
export function shareImage(own?: string | null): string {
  const url = (own ?? "").trim();
  return url ? absoluteUrl(url) : DEFAULT_SHARE_IMAGE();
}

/**
 * Next does not merge a nested openGraph/twitter object with the one above it, so every page that sets its own
 * must say its image itself. This adds both, with `images` always present.
 */
export function withShareMeta(meta: Metadata, opts: { path?: string; image?: string | null } = {}): Metadata {
  const title = typeof meta.title === "string" ? meta.title : meta.title && "absolute" in meta.title ? meta.title.absolute : undefined;
  const description = meta.description ?? undefined;
  const image = shareImage(opts.image);
  return {
    ...meta,
    openGraph: { siteName: "NAAMPATA", type: "website", locale: "en", ...(title ? { title } : {}), ...(description ? { description } : {}), ...(opts.path ? { url: absoluteUrl(opts.path) } : {}), images: [{ url: image }] },
    twitter: { card: "summary_large_image", ...(title ? { title } : {}), ...(description ? { description } : {}), images: [image] },
  };
}
