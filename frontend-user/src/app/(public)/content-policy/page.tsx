import { LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("content-policy");

export default function Page() {
  return <LegalPage slug="content-policy" />;
}
