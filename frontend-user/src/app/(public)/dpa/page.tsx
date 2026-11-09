import { LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("dpa");

export default function Page() {
  return <LegalPage slug="dpa" />;
}
