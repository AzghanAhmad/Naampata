import { ItemsView } from "@/features/business/items/items-view";

export const metadata = { title: "Your offers" };

export default function Page() {
  return <ItemsView fixedKind="OFFER" />;
}
