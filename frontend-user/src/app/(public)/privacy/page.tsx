import { LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("privacy");

export default function Page() {
  return <LegalPage slug="privacy" />;
}
