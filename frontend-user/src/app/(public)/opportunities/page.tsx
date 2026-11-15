import { ItemsIndexPage, itemsIndexMetadata } from "@/features/items/public-pages";

export const metadata = itemsIndexMetadata("OPPORTUNITY");

export default function Page() {
  return <ItemsIndexPage kind="OPPORTUNITY" />;
}
