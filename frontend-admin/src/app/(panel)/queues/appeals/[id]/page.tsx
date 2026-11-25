"use client";

import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useAppeal } from "@/features/moderation/hooks/use-queues";
import { AppealCard } from "@/features/moderation/components/appeal-card";

export default function AppealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const query = useAppeal(id);
  return (
    <RequirePermission anyOf={["VIEW_REVIEW_QUEUE", "DECIDE_AFFILIATE_APPEAL"]}>
      <PageHeader title="Appeal" back={{ href: "/queues/appeals", label: "Appeals" }} />
      <QueryBoundary query={query}>{(appeal) => <AppealCard appeal={appeal} detailed onDecided={() => router.push("/queues/appeals")} />}</QueryBoundary>
    </RequirePermission>
  );
}
