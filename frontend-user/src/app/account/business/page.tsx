import { redirect } from "next/navigation";

export const metadata = { title: "Your business" };

export default function BusinessIndex() {
  redirect("/account/business/dashboard");
}
