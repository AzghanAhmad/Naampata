import { ItemsView } from "@/features/business/items/items-view";

export const metadata = { title: "Your events" };

export default function Page() {
  return <ItemsView fixedKind="EVENT" />;
}
