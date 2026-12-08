import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { CookieConsent } from "@/components/layout/cookie-consent";
import { SiteStatusBanner } from "@/components/layout/site-status-banner";
import { SITE_URL, absoluteUrl } from "@/constants/site-url";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

const DESCRIPTION = "Find trusted local businesses, contact them directly, read reviews and post what you need.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "NAAMPATA - Find local businesses near you", template: "%s | NAAMPATA" },
  description: DESCRIPTION,
  // The share image comes from app/opengraph-image.tsx and app/twitter-image.tsx, so every page carries it.
  openGraph: { siteName: "NAAMPATA", type: "website", locale: "en", title: "NAAMPATA - Find local businesses near you", description: DESCRIPTION, images: [{ url: absoluteUrl("/opengraph-image") }] },
  twitter: { card: "summary_large_image", title: "NAAMPATA - Find local businesses near you", description: DESCRIPTION, images: [absoluteUrl("/opengraph-image")] },
};

export const viewport: Viewport = { themeColor: "#0b1f3a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh font-sans antialiased">
        <a href="#main" className="sr-only z-50 rounded-lg bg-navy-900 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <SiteStatusBanner />
        <Providers>{children}</Providers>
        <CookieConsent />
      </body>
    </html>
  );
}
