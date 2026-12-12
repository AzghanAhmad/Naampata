/**
 * The free Free -> Paid switch (POST /businesses/:id/plan) exists only so the test environment can try the Paid plan without
 * the app stores. The client's rule (BL 11.4, AP 4.6): a plan becomes Paid only from a verified store purchase.
 *
 * ALLOW_FREE_PLAN_SWITCH (environment variable, not an admin setting, so no screen can turn it back on):
 *   - "true"  -> allowed, "false" -> blocked, whatever NODE_ENV is.
 *   - unset   -> allowed outside production, BLOCKED in production.
 * Set it to false before launch. Going back to Free is always allowed.
 */
export function freePlanSwitchAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = env.ALLOW_FREE_PLAN_SWITCH?.trim().toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return env.NODE_ENV !== "production";
}

/** Plan source shown read-only to admins: Store purchase #id, Test switch or Seed. */
export function planSourceLabel(source: string | null | undefined, ref: string | null | undefined, plan: string): string {
  if (plan !== "PAID") return "Free plan";
  if (source === "STORE") return ref ? `Store purchase #${ref.slice(0, 8)}` : "Store purchase";
  if (source === "TEST_SWITCH") return "Test switch (set by the owner without a store purchase; not a real purchase)";
  if (source === "SEED") return "Seed";
  return "Unknown (no purchase on record)";
}
