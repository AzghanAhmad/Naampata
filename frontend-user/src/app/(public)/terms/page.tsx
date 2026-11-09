import { LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("terms");

export default function Page() {
  return <LegalPage slug="terms" />;
}
