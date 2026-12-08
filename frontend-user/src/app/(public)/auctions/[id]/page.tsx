import { AuctionDetailPage, auctionDetailMetadata } from "@/features/items/public-pages";

type Params = { id: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  return auctionDetailMetadata((await params).id);
}

export default async function Page({ params }: { params: Promise<Params> }) {
  return <AuctionDetailPage id={(await params).id} />;
}
