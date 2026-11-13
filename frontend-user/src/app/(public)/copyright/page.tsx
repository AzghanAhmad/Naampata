import type { Metadata } from "next";
import { LegalDocument, type Block } from "@/components/content/legal-document";
import { CopyrightForm } from "@/features/support/copyright-form";
import doc from "@/content/copyright.json";

export const metadata: Metadata = { title: "IP, Copyright and DMCA Policy", alternates: { canonical: "/copyright" } };

/** The policy text, then the complaint form the website must offer (PRD-02 4.8). */
export default function Page() {
  return (
    <LegalDocument
      blocks={doc as Block[]}
      after={
        <section id="complaint" className="container-page pb-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-ink">Report copied content</h2>
            <p className="mt-2 mb-6 text-muted">If someone has copied your photo or text onto NAAMPATA, tell us here.</p>
            <CopyrightForm />
          </div>
        </section>
      }
    />
  );
}
