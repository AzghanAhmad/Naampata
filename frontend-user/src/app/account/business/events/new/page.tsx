import { Suspense } from "react";
import { CardSkeleton } from "@/components/ui";
import { ItemCreate } from "@/features/business/items/item-create";

export const metadata = { title: "New event" };

export default function Page() {
  return (
    <Suspense fallback={<CardSkeleton lines={6} />}>
      <ItemCreate fixedKind="EVENT" />
    </Suspense>
  );
}
