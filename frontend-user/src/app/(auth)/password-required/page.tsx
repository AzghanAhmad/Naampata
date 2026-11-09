import { Suspense } from "react";
import { ForcedPasswordView } from "@/features/auth/forced-password-view";

export const metadata = { title: "Choose a new password" };

export default function Page() {
  return (
    <Suspense>
      <ForcedPasswordView />
    </Suspense>
  );
}
