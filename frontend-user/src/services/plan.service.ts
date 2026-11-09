import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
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
  subscription(): Promise<Subscription> {
    if (useMocks) return delay(subscription);
    return api.get(`/me/subscription`);
  },
};
