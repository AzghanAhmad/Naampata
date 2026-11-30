import { api } from "@/lib/api-client";
/** NO BACKEND YET: plans and payments has no API endpoints, so this service always serves its demo data (it must not call missing routes). */
const useMocks = true;
import { delay } from "./mock/delay";
import { planFeatures, planPricing, subscription } from "./mock/account.data";
import type { PlanFeatureRow, PlanPricing, Subscription } from "@/types/plan";

/** Web never takes payment (Rulebook 2.2.2); these calls only read state and prices. */
export const planService = {
  pricing(countryCode: string): Promise<PlanPricing> {
    if (useMocks) return delay(planPricing[countryCode] ?? { ...planPricing.DEFAULT, countryCode });
    return api.get(`/plans/pricing`, { query: { country: countryCode }, next: { revalidate: 3600 } });
  },
  features(): Promise<PlanFeatureRow[]> {
    if (useMocks) return delay(planFeatures, 0);
    return api.get(`/plans/features`, { next: { revalidate: 3600 } });
  },
  /** Switches the business between Free and Paid. No payment is taken yet. */
  async switchPlan(businessId: string, plan: "FREE" | "PAID"): Promise<{ id: string; plan: "FREE" | "PAID"; changed: boolean }> {
    return api.post(`/businesses/${businessId}/plan`, { plan });
  },
  subscription(): Promise<Subscription> {
    if (useMocks) return delay(subscription);
    return api.get(`/me/subscription`);
  },
};
