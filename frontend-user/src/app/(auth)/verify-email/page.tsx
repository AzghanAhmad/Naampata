import { Suspense } from "react";
import { VerifyEmailLinkView } from "@/features/auth/verify-email-link-view";

export const metadata = { title: "Verify your email" };

export default function Page() {
  return (
    <Suspense>
      <VerifyEmailLinkView />
    </Suspense>
  );
}
