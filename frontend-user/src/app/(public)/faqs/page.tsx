import type { Metadata } from "next";
import Link from "next/link";
import { StaticPage } from "@/components/layout/static-page";
import { FaqBrowser, type Faq } from "@/features/faqs/faq-browser";
import faqs from "@/content/faqs.json";

// Named "NAAMPATA FAQs" so it is never confused with the FAQs a business writes on its own listing (PRD-02 2.8.1).
export const metadata: Metadata = {
  title: "NAAMPATA FAQs",
  description: "Answers to common questions about using NAAMPATA, listing a business, your account and earning with NAAMPATA.",
  alternates: { canonical: "/faqs" },
};

/** Server-rendered: every answer is in the HTML for search engines; the tabs and search only hide and show (PRD-02 2.1, 2.8.1). */
export default function FaqsPage() {
  return (
    <StaticPage title="NAAMPATA FAQs" description="Find a quick answer. Prices and amounts are on the For businesses and Earn with NAAMPATA pages.">
      <FaqBrowser faqs={faqs as Faq[]} />
      <p className="pt-4 text-sm text-muted">
        Plan prices: <Link href="/business" className="font-medium text-brand-600 hover:underline">For businesses</Link>. Affiliate amounts:{" "}
        <Link href="/affiliate" className="font-medium text-brand-600 hover:underline">Earn with NAAMPATA</Link>.
      </p>
      <p className="text-base font-medium">
        Still need help? <Link href="/contact" className="text-brand-600 hover:underline">Contact us</Link>
      </p>
    </StaticPage>
  );
}
