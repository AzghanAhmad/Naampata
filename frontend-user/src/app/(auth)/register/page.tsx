import { Suspense } from "react";
import { JoinForm } from "@/features/auth/join-form";

export const metadata = { title: "Join" };

export default function Page() {
  return (
    <Suspense>
      <JoinForm />
    </Suspense>
  );
}
