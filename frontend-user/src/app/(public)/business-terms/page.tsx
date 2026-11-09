import { LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("business-terms");

export default function Page() {
  return <LegalPage slug="business-terms" />;
}
