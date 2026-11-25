"use client";

import { useState } from "react";
import { Gavel } from "lucide-react";
import { Tabs } from "@/components/ui";
import { usePermissions } from "@/hooks/use-permission";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useAppeals } from "@/features/moderation/hooks/use-queues";
import type { AppealItem } from "@/types/moderation";
import { AppealCard } from "@/features/moderation/components/appeal-card";

export default function AppealsPage() {
  const query = useAppeals();
  const held = usePermissions();
  const [filter, setFilter] = useState<"all" | "affiliate">("all");
  const canAffiliate = held.includes("DECIDE_AFFILIATE_APPEAL");
  const canGeneral = held.includes("VIEW_REVIEW_QUEUE");
  const visible = (list: AppealItem[]) => list.filter((a) => (a.affiliate ? canAffiliate : canGeneral) && (filter === "all" || a.affiliate));
  return (
    <RequirePermission anyOf={["VIEW_REVIEW_QUEUE", "DECIDE_AFFILIATE_APPEAL"]}>
      <PageHeader title="Appeals" description="Oldest first. Target: a decision within 7 days. The person who made the original decision cannot decide the appeal." />
      {canAffiliate && canGeneral && <Tabs className="mb-4" value={filter} onChange={setFilter} items={[{ value: "all", label: "All appeals" }, { value: "affiliate", label: "Affiliate" }]} />}
      {/* Affiliate appeals go only to the Affiliate Manager and Super Admin; a Content Moderator never sees them (AP 4.3). */}
      <QueryBoundary query={query} isEmpty={(d) => visible(d).length === 0} empty={{ title: "No open appeals", icon: <Gavel className="h-6 w-6" /> }}>
        {(all) => (
          <div className="space-y-4">
            {visible(all).map((a) => (
              <AppealCard key={a.id} appeal={a} />
            ))}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
