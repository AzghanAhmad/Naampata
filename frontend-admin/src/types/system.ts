export interface IndexStatus {
  state: "Idle" | "Rebuilding";
  lastRebuildAt: string | null;
  lastRebuildBy: string | null;
  /** Rows that differ between the index and the database (S 11.2.1). */
  mismatches: number;
}

export interface CacheClear {
  id: string;
  scope: "city" | "category";
  value: string;
  at: string;
  by: string;
}

export interface RateLimitOverride {
  id: string;
  accountId: string;
  limit: string;
  value: string;
  reason: string;
  at: string;
  by: string;
}

export interface MapKey {
  id: string;
  label: string;
  /** Only the last four characters are ever shown in the panel. */
  maskedKey: string;
  restrictions: string;
  updatedAt: string;
  updatedBy: string;
}

/** S 11.2: the read-only search screens. */
export interface SearchHealth {
  indexed: number;
  searchableInDatabase: number;
  requestsPerMinute: number;
  medianAnswerMs: number;
  p95AnswerMs: number;
  failures24h: number;
  indexLagSeconds: number;
  cache: { hitRatePercent: number; clearsFired: number; warmJobsDone: number };
  rateLimitHits: { who: string; kind: "account" | "IP"; limit: string; hits: number }[];
  /** S 11.2.2: only accounts already flagged for abuse; never a free look-up. */
  flaggedAccountSearches: { accountId: string; searches30d: number; flaggedFor: string }[];
  categoryGaps: { words: string; searches: number }[];
}
