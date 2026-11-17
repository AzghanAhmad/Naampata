import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/affiliate-policy.json";

export const metadata: Metadata = { title: "Affiliate Commission Policy", alternates: { canonical: "/affiliate-policy" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
