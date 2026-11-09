import { LegalPage, RefundBody, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("refunds");

export default function Page() {
  return <LegalPage slug="refunds"><RefundBody /></LegalPage>;
}
