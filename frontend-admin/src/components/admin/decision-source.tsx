import { Badge } from "@/components/ui";

/**
 * S3 (DSA Art. 17(3)(c)): every hide, removal or rejection says who decided. The Safety Gate already stores which it
 * was (SF 3.9), so this only shows the stored value.
 */
export function DecisionSource({ automatic }: { automatic: boolean }) {
  return <Badge tone={automatic ? "info" : "navy"}>{automatic ? "Decided automatically" : "Decided by a person"}</Badge>;
}
