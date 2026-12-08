import { Suspense } from "react";
import { CardSkeleton } from "@/components/ui";
import { ItemDetail } from "@/features/business/items/item-detail";

export const metadata = { title: "Event details (business)" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<CardSkeleton lines={6} />}>
      <ItemDetail id={id} />
    </Suspense>
  );
}
