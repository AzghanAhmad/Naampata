import { Suspense } from "react";
import { RecoverView } from "@/features/auth/recover-view";

export const metadata = { title: "Keep your account" };

export default function Page() {
  return (
    <Suspense>
      <RecoverView />
    </Suspense>
  );
}
