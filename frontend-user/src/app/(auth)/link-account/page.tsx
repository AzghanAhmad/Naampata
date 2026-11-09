import { Suspense } from "react";
import { LinkView } from "@/features/auth/link-view";

export const metadata = { title: "Link your account" };

export default function Page() {
  return (
    <Suspense>
      <LinkView />
    </Suspense>
  );
}
