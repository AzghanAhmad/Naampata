import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import doc from "@/content/content-policy.json";

export const metadata: Metadata = { title: "Content Moderation Policy", alternates: { canonical: "/content-policy" } };

export default function Page() {
  return <LegalDocument blocks={doc as Block[]} />;
}
