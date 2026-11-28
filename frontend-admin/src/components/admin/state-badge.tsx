import { Badge, type BadgeTone } from "@/components/ui";

const TONES: Record<string, BadgeTone> = {
  active: "success",
  live: "success",
  open: "brand",
  answered: "info",
  closed: "neutral",
  suspended: "danger",
  deletion_pending: "danger",
  left: "neutral",
  removed: "neutral",
  locked: "warning",
  invited: "info",
  unverified: "info",
  restricted: "warning",
  approved: "success",
  expired: "neutral",
  retired: "neutral",
  dormant: "warning",
  deactivated: "neutral",
  deleted: "neutral",
  rejected: "danger",
  pending: "info",
  hidden: "warning",
  draft: "neutral",
  tested: "info",
  sending: "brand",
  sent: "success",
  stopped: "danger",
  emergency_hidden: "danger",
  rule_hidden: "warning",
  visible: "success",
};

export function StateBadge({ state }: { state: string }) {
  const label = state.replace(/_/g, " ");
  return (
    <Badge tone={TONES[state.toLowerCase()] ?? "neutral"} dot>
      {label.charAt(0).toUpperCase() + label.slice(1)}
    </Badge>
  );
}
