import { CookieList, LegalPage, legalMetadata } from "@/features/legal/legal-page";

export const metadata = legalMetadata("cookies");

export default function Page() {
  return <LegalPage slug="cookies"><CookieList /></LegalPage>;
}
