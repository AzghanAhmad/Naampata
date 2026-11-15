import { ItemDetailPage, itemDetailMetadata } from "@/features/items/public-pages";

type Params = { id: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  return itemDetailMetadata("OFFER", (await params).id);
}

export default async function Page({ params }: { params: Promise<Params> }) {
  return <ItemDetailPage kind="OFFER" id={(await params).id} />;
}
