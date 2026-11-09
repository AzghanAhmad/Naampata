import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequestForm } from "@/features/requests/request-form";

export const metadata = { title: "Post a request" };

export default function NewRequestPage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "My requests", href: "/account/requests" }, { label: "Post a request" }]}
        title="Post a request"
        description="Free and private. Your request is live for 7 days and only matched businesses can see it."
      />
      <Suspense><RequestForm /></Suspense>
    </>
  );
}
