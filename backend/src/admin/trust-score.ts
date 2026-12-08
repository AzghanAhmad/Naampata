/**
 * The one trust score used by the admin panel (Review Queue cards, reporter trust). 0 to 100, higher is more trusted.
 * Documented, deliberately simple, and pure so it can be tested and replaced in one place:
 *   start 50
 *   + up to 30 for account age (full marks at one year)
 *   + 10 when the email is verified
 *   + up to 10 for 10 or more rating-bearing contributions that stayed published (reviews, live posts)
 *   - 15 for every prior violation (an admin removed or recorded a violation on something the account owns)
 * The result is clamped to 0..100 and rounded.
 */
export interface TrustInputs {
  accountAgeDays: number;
  emailVerified?: boolean;
  priorViolations: number;
  /** Reviews and posts of the account that are still published. */
  keptContributions?: number;
}

export function trustScore(i: TrustInputs): number {
  const age = Math.min(Math.max(i.accountAgeDays, 0) / 365, 1) * 30;
  const verified = i.emailVerified ? 10 : 0;
  const kept = Math.min(Math.max(i.keptContributions ?? 0, 0) / 10, 1) * 10;
  const score = 50 + age + verified + kept - 15 * Math.max(i.priorViolations, 0);
  return Math.round(Math.min(100, Math.max(0, score)));
}

export function ageInDays(createdAt: Date, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / 86_400_000));
}
