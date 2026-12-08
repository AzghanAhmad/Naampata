/**
 * Warning ladder (AP 4.6). Every recorded violation is one step:
 * 0 = Clean, 1 = Warning 1, 2 = Warning 2, 3 = Final warning, 4 or more = Ban review
 * (an admin may then propose a ban, which a second admin must confirm).
 * The trust score is NOT computed here: there is one formula for the whole panel, trustScore() in trust-score.ts.
 */
export const LADDER_STEPS = ["Clean", "Warning 1", "Warning 2", "Final warning", "Ban review"] as const;

export function ladderPosition(violationCount: number): { step: number; label: string; steps: readonly string[] } {
  const step = Math.max(0, Math.min(LADDER_STEPS.length - 1, violationCount));
  return { step, label: LADDER_STEPS[step], steps: LADDER_STEPS };
}
