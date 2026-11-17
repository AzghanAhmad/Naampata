import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/business-terms.json";

// Fixed ids for the two redirect targets (PRD-02 4.2.1): Section 7 Paying, Section 13 customer data.
const ANCHORS = { "7. Paying": "paying", "13. Your content and your customers": "customer-data" };

export const metadata: Metadata = { title: "Business Terms of Service", alternates: { canonical: "/business-terms" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} anchors={ANCHORS} />;
}
