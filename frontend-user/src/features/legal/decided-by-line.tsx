import { DECIDED_BY_LABEL } from "@/constants/policy";
import type { DecidedBy } from "@/types/engagement";

/** S3 (DSA Art. 17(3)(c)): shows the stored `decidedBy` value on any hide, removal or rejection notice. */
export function DecidedByLine({ decidedBy, className }: { decidedBy?: DecidedBy | null; className?: string }) {
  if (!decidedBy) return null;
  return <p className={className ?? "text-caption"}>{DECIDED_BY_LABEL[decidedBy]}</p>;
}
