import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/privacy.json";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
