import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/dpa.json";

export const metadata: Metadata = { title: "Data Processing Agreement", alternates: { canonical: "/dpa" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
