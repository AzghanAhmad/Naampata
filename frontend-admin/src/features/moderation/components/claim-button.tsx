"use client";

import { Button } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import type { PermissionKey } from "@/types/permission";
import { useStartReview } from "../hooks/use-queues";

/** "Start review": assigns a report or an appeal to me and moves it to Under review. Shown only with the deciding key. */
export function ClaimButton({ kind, id, permission }: { kind: "report" | "appeal"; id: string; permission: PermissionKey }) {
  const allowed = usePermission(permission);
  const claim = useStartReview(kind);
  if (!allowed) return null;
  return (
    <Button size="sm" variant="ghost" loading={claim.isPending} onClick={() => claim.mutate(id)}>
      Start review
    </Button>
  );
}
