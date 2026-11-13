import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/business-terms.json";

export const metadata: Metadata = { title: "Business Terms of Service", alternates: { canonical: "/business-terms" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
