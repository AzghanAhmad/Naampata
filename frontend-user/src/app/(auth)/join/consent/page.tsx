import { Suspense } from "react";
import { ConsentView } from "@/features/auth/consent-view";

export const metadata = { title: "Almost done" };

export default function Page() {
  return (
    <Suspense>
      <ConsentView />
    </Suspense>
  );
}
