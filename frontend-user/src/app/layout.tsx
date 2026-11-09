import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { CookieConsent } from "@/components/layout/cookie-consent";
import { SiteStatusBanner } from "@/components/layout/site-status-banner";
import { env } from "@/config/env";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: "NAAMPATA — Find local businesses near you", template: "%s · NAAMPATA" },
  description: "Find trusted local businesses, contact them directly, read reviews and post what you need.",
  openGraph: { siteName: "NAAMPATA", type: "website", locale: "en" },
  twitter: { card: "summary_large_image" },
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
