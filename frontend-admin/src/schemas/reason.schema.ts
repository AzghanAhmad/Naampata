import { z } from "zod";
import { NOTE_MAX } from "@/constants/reasons";

/** Every admin action: a reason from the fixed list plus an optional note of at most 500 characters (AP 4.4). */
export function reasonSchema(reasons: readonly string[], noteRequired = false) {
  return z.object({
    reason: z.string().refine((r) => reasons.includes(r), "Choose a reason"),
    note: noteRequired
      ? z.string().trim().min(1, "Write a one-line reason").max(NOTE_MAX)
      : z.string().max(NOTE_MAX),
  });
}

export type ReasonForm = { reason: string; note: string };
