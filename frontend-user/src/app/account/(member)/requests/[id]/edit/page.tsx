"use client";

import { Suspense, use } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequestForm } from "@/features/requests/request-form";

export default function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "My requests", href: "/account/requests" }, { label: "Edit request" }]}
        title="Edit request"
        description="Only an open request can be edited. Closed or expired requests can be reposted instead."
      />
      <Suspense><RequestForm editId={id} /></Suspense>
    </>
  );
}
