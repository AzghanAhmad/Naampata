import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/refunds.json";

export const metadata: Metadata = { title: "Refund Policy", alternates: { canonical: "/refunds" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
