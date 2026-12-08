import { Suspense } from "react";
import { CardSkeleton } from "@/components/ui";
import { ItemEdit } from "@/features/business/items/item-create";

export const metadata = { title: "Edit event" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<CardSkeleton lines={6} />}>
      <ItemEdit id={id} />
    </Suspense>
  );
}
