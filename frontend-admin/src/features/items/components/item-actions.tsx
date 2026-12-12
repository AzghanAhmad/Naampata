"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ACTION_EFFECTS, ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import type { ItemDetail } from "@/types/item";
import type { ModerationAction } from "@/types/moderation";
import type { PermissionKey } from "@/types/permission";
import { useQueryClient } from "@tanstack/react-query";
import { useOfferAction } from "@/features/offers/hooks/use-offers";
import { useItemDecision } from "../hooks/use-items";

/** The API moves a post REMOVED from Pending, Scheduled or Live and back only from Removed; a review is removed or restored the same way. */
const REMOVABLE = ["PENDING", "SCHEDULED", "LIVE", "PUBLISHED"];

function validActions(item: ItemDetail): ModerationAction[] {
  const status = item.backendStatus ?? "";
  if (status === "REMOVED") return ["restore"];
  // A review the word filter is holding can be published (restore) or removed.
  if (status === "CHECKING") return ["restore", "remove"];
  return REMOVABLE.includes(status) ? ["remove"] : [];
}

/** Remove and restore only; clearing, recording a violation and escalating are decisions on a report (Review Queue). */
export function ItemActions({ item }: { item: ItemDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [action, setAction] = useState<ModerationAction | null>(null);
  const decide = useItemDecision(() => setAction(null));
  const qc = useQueryClient();
  const [review, setReview] = useState<"approve" | "decline" | null>(null);
  const reviewAct = useOfferAction(() => {
    setReview(null);
    qc.invalidateQueries({ queryKey: ["items"] });
  });

  const key: PermissionKey = item.type === "review" ? "review.moderate" : "listing.moderate";
  const canDecide = item.type !== "review" && item.backendStatus === "PENDING" && held.includes(key);
  const actions = held.includes(key) ? validActions(item) : [];
  if (actions.length === 0 && !canDecide) return null;

  return (
    <Card>
      <CardHeader title="Actions" description="One item, one decision, one log entry." />
      <CardBody className="flex flex-wrap gap-2">
        {canDecide && (
          <>
            <Button variant="navy" size="sm" onClick={() => setReview("approve")}>Release hold</Button>
            <Button variant="danger" size="sm" onClick={() => setReview("decline")}>Send back</Button>
          </>
        )}
        {actions.map((a) => (
          <Button key={a} variant={a === "remove" ? "danger" : "navy"} size="sm" onClick={() => setAction(a)}>
            {ACTION_LABELS[a]}
          </Button>
        ))}
      </CardBody>
      {review && (
        <ReasonDialog
          open
          onClose={() => setReview(null)}
          title={`${review === "approve" ? "Release hold" : "Send back"}: ${item.title}`}
          description={review === "approve" ? "Releases the automatic-check hold. The post becomes public once it also has paid days. The owner is notified." : "Sends the post back to the owner as a draft with your reason. The owner is notified."}
          reasons={review === "approve" ? ["Passed the check"] : ["Misleading or unclear", "Photo or wording not allowed", "Wrong place or scope", "Missing information", "Other"]}
          confirmLabel={review === "approve" ? "Release hold" : "Send back"}
          tone={review === "decline" ? "danger" : "default"}
          pending={reviewAct.isPending}
          onConfirm={(v) => reviewAct.mutate({ offerId: item.id, kind: review, reason: v.reason, note: v.note || undefined })}
        />
      )}
      {action && (
        <ReasonDialog
          open
          onClose={() => setAction(null)}
          title={`${ACTION_LABELS[action]}: ${item.title}`}
          description={ACTION_EFFECTS[action]}
          reasons={reasonsFor(`action:${action}`)}
          confirmLabel={`Confirm ${ACTION_LABELS[action].toLowerCase()}`}
          tone={action === "remove" ? "danger" : "default"}
          pending={decide.isPending}
          onConfirm={(v) => decide.mutate({ itemId: item.id, action, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </Card>
  );
}
