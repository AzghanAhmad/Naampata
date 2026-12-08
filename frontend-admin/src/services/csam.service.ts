import { api } from "@/lib/api-client";

export type CsamCaseStatus = "OPEN" | "CONFIRMED" | "CLEARED";

export interface CsamCase {
  id: string;
  source: "SCAN" | "REPORT";
  status: CsamCaseStatus;
  listingId: string | null;
  businessId: string | null;
  hasImage: boolean;
  detectedAt: string;
  decidedAt: string | null;
  note: string | null;
  escalationNote: string | null;
}

/** Reasons accepted by the API for each decision (backend/src/csam/csam.service.ts). */
export const CSAM_CONFIRM_REASONS = ["Image shows child sexual abuse material", "Matches a known hash"] as const;
export const CSAM_CLEAR_REASONS = ["Not CSAM: false match", "Not CSAM: adult content or other", "Duplicate case"] as const;

/** The CSAM Queue API. Opening the list and revealing an image are both written to the audit log by the server. */
export const csamService = {
  cases: (status?: CsamCaseStatus) => api.get<CsamCase[]>("/admin/csam/cases", { query: { status } }),
  count: () => api.get<{ open: number }>("/admin/csam/count"),
  reveal: (id: string) => api.post<{ id: string; url: string | null }>(`/admin/csam/cases/${id}/reveal`, {}),
  decide: (id: string, decision: "CONFIRM" | "CLEAR", reason: string, escalationNote?: string) =>
    api.post<{ id: string; status: CsamCaseStatus }>(`/admin/csam/cases/${id}/decision`, { decision, reason, escalationNote }),
};
