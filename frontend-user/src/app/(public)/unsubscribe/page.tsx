import { Suspense } from "react";
import { StaticPage } from "@/components/layout/static-page";
import { UnsubscribeView } from "@/features/account/unsubscribe-view";

export const metadata = { title: "Unsubscribe", robots: { index: false } };

/** Works without signing in; the token in the email link identifies the address (Rulebook 8.12.5). */
export default function UnsubscribePage() {
  return (
    <StaticPage title="Unsubscribe from NAAMPATA news">
      <Suspense>
        <UnsubscribeView />
      </Suspense>
    </StaticPage>
  );
}
