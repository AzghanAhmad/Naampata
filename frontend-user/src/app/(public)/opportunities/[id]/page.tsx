import { ItemDetailPage, itemDetailMetadata } from "@/features/items/public-pages";

type Params = { id: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  return itemDetailMetadata("OPPORTUNITY", (await params).id);
}

export default async function Page({ params }: { params: Promise<Params> }) {
  return <ItemDetailPage kind="OPPORTUNITY" id={(await params).id} />;
}
