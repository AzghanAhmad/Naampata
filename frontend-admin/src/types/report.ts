import type { TableBlock } from "./analytics";

/** The one action a passive report row may carry (BL 11.8): add a typed language, or remove a suggestion. */
export type ReportRowAction = { kind: "add_language"; value: string } | { kind: "remove_suggestion"; value: string };

export interface PassiveReport {
  slug: string;
  generatedAt: string;
  tables: TableBlock[];
  /** Per-row action for the first table, by row index. */
  rowActions?: (ReportRowAction | null)[];
  /** The API has no data source for this report, so nothing is shown (never sample rows). */
  unavailable?: boolean;
}
