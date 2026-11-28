import type { AdminAlert } from "@/types/alert";
import { nextId } from "./helpers";

/**
 * The Alerts screens read the real API now (GET /alerts). This remains only so the mock-only affiliate programme, which has
 * no backend yet, can still raise its own sample alerts; nothing displays them.
 */
export const alerts: AdminAlert[] = [];

/** Raise a sample alert from a mock action. */
export function pushAlert(input: Omit<AdminAlert, "id" | "createdAt" | "acknowledgedBy" | "acknowledgedAt">): void {
  alerts.unshift({ ...input, id: nextId("al"), createdAt: new Date().toISOString(), acknowledgedBy: null, acknowledgedAt: null });
}
