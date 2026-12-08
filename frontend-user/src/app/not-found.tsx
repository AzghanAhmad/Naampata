import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { SearchBox } from "@/components/search/search-box";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found", description: "This page could not be found on NAAMPATA. Try a search instead.", robots: { index: false, follow: true } };

/** Unknown addresses get a real 404 with the search box, never a silent redirect home (PRD-02). */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <p className="text-sm font-semibold text-brand-600">404</p>
        <h1 className="mt-2 text-page-title">We couldn&apos;t find that page</h1>
        <p className="mt-2 max-w-md text-meta">The link may be old, or the page may not be available. Try a search instead.</p>
        <div className="mt-8 w-full max-w-xl"><SearchBox /></div>
        <ButtonLink href="/" variant="ghost" className="mt-4">Go to home</ButtonLink>
      </main>
      <SiteFooter />
    </>
  );
}
