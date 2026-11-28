import { api } from "@/lib/api-client";
/** NO BACKEND YET: legal content CMS has no API endpoints, so this service always serves its demo data (it must not call missing routes). */
const useMocks = true;
import { delay } from "./mock/delay";
import type { LegalChange } from "@/features/legal/legal-change-notice";

/** Mock: a pending MATERIAL version, switched on by the dev query `?legalNotice=1` (PRD-02 5.5). */
let mockPending: (LegalChange & { version: string }) | null = null;

export const legalService = {
  setDemoPending(on: boolean) {
    mockPending = on ? { version: "2026-11", title: "Terms of Service", slug: "terms", summary: "We changed how reviews and reports are handled. Please read and accept to keep posting." } : null;
  },
  /** TODO(spec): AP 6.2 — the API reports the pending material version for the signed-in account. */
  pending(): Promise<(LegalChange & { version: string }) | null> {
    if (useMocks) return delay(mockPending, 150);
    return api.get("/me/legal/pending");
  },
  /** Rulebook 8.12.2/11.3: acceptance is a consent record. */
  consent(version: string): Promise<void> {
    if (useMocks) {
      mockPending = null;
      return delay(undefined, 300);
    }
    return api.post("/me/legal/consent", { version });
  },
};
