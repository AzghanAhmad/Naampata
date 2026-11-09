import { Suspense } from "react";
import { UndoEmailView } from "@/features/auth/undo-email-view";

export const metadata = { title: "Undo this change" };

export default function Page() {
  return (
    <Suspense>
      <UndoEmailView />
    </Suspense>
  );
}
