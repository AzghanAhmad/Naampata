import { api } from "@/lib/api-client";
/** NO BACKEND YET: plans and payments has no API endpoints, so this service always serves its demo data (it must not call missing routes). */
const useMocks = true;
import { delay } from "./mock/delay";
import { planFeatures, subscription } from "./mock/account.data";
import type { PlanFeatureRow, PlanPricing, Subscription } from "@/types/plan";

/** Web never takes payment (Rulebook 2.2.2); these calls only read state and prices. */
export const planService = {
  /** The saved store copy for the country (GET /plans/prices). No saved copy, or no country: prices are null and nothing is shown (SP 4.2.3). */
  async pricing(countryCode: string): Promise<PlanPricing> {
    const code = countryCode.trim().toUpperCase();
    const none: PlanPricing = { countryCode: code, prices: null, checkedAt: null };
    if (!/^[A-Z]{2}$/.test(code)) return none;
    try {
      const r = await api.get<{ countryCode: string; price: { currency: string; monthlyMinor: number; yearlyMinor: number; savePercent: number | null; savedAt: string } | null }>(`/plans/prices`, { query: { country: code }, next: { revalidate: 300 } });
      if (!r.price) return none;
      const digits = new Intl.NumberFormat("en", { style: "currency", currency: r.price.currency }).resolvedOptions().maximumFractionDigits ?? 2;
      const div = 10 ** digits;
      return {
        countryCode: code,
        prices: [
          { period: "MONTHLY", amount: r.price.monthlyMinor / div, currency: r.price.currency },
          { period: "YEARLY", amount: r.price.yearlyMinor / div, currency: r.price.currency },
        ],
        checkedAt: r.price.savedAt,
        savePercent: r.price.savePercent,
      };
    } catch {
      return none;
    }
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
