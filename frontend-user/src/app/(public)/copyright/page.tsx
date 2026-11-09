import { LegalPage, legalMetadata } from "@/features/legal/legal-page";
import { CopyrightForm } from "@/features/support/copyright-form";

export const metadata = legalMetadata("copyright");

export default function CopyrightPage() {
  return (
    <LegalPage slug="copyright">
      <h2>Report stolen photos or text</h2>
      <CopyrightForm />
    </LegalPage>
  );
}
