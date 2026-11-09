"use client";

import { Gavel } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useAppeals } from "@/features/moderation/hooks/use-queues";
import { AppealCard } from "@/features/moderation/components/appeal-card";

export default function AppealsPage() {
  const query = useAppeals();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader title="Appeals" description="Oldest first. Target: a decision within 7 days. The person who made the original decision cannot decide the appeal." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No open appeals", icon: <Gavel className="h-6 w-6" /> }}>
        {(appeals) => (
          <div className="space-y-4">
            {appeals.map((a) => (
              <AppealCard key={a.id} appeal={a} />
            ))}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
