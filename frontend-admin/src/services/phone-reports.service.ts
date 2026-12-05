import { api } from "@/lib/api-client";

export type NumberStatus = "VISIBLE" | "HIDDEN_AUTO" | "CONFIRMED_HIDDEN" | "RESTORED";

export interface ReportedNumber {
  id: string;
  businessId: string;
  businessName: string;
  businessPath: string;
  number: string;
  numberKey: string;
  reports: number;
  recentReports: number;
  reasons: Record<string, number>;
  lastReportAt: string;
  status: NumberStatus;
  decidedAt: string | null;
  reason: string | null;
}

export interface ReportedNumbers {
  items: ReportedNumber[];
  rule: { threshold: number; windowDays: number };
}

/** Real API only: GET /admin/phone-reports and POST /admin/phone-reports/decision. */
export const phoneReportsService = {
  list: () => api.get<ReportedNumbers>("/admin/phone-reports"),
  decide: (input: { businessId: string; number: string; decision: "RESTORE" | "KEEP_HIDDEN"; reason: string }) =>
    api.post<unknown>("/admin/phone-reports/decision", input),
};
