import { Suspense } from "react";
import { ProviderCallbackView } from "@/features/auth/provider-callback-view";

export const metadata = { title: "Signing in" };

export default function Page() {
  return (
    <Suspense>
      <ProviderCallbackView />
    </Suspense>
  );
}
