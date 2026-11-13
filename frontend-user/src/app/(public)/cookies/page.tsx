import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/cookies.json";

export const metadata: Metadata = { title: "Cookie Policy", alternates: { canonical: "/cookies" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
