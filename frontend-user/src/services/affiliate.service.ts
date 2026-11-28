import { api } from "@/lib/api-client";
/** NO BACKEND YET: affiliate programme has no API endpoints, so this service always serves its demo data (it must not call missing routes). */
const useMocks = true;
import { delay, fail, paginate } from "./mock/delay";
import { AFFILIATE_DEMOS, affiliateTriggers, demoPayouts, demoProfile, demoReferrals, type AffiliateDemo } from "./mock/affiliate.data";
import { AF, AF_MESSAGES, DEFAULT_AFFILIATE_SETTINGS, type AffiliateSettings } from "@/constants/affiliate";
import type { CursorPage } from "@/types/common";
import type { AffiliateProfile, CodeChallenge, JoinDetails, Payout, Referral, WhatsappStatus } from "@/types/affiliate";

/* Mock state lives in memory only; `?demo=` (mock mode only) picks the starting record. */
let mockProfile: AffiliateProfile | null = null;
let mockDemo: AffiliateDemo | null = null;
let mockWhatsapp = false;

function seed(demo?: string | null) {
  const d = (AFFILIATE_DEMOS as string[]).includes(demo ?? "") ? (demo as AffiliateDemo) : null;
  if (d && d !== mockDemo) {
    mockDemo = d;
    mockProfile = demoProfile(d);
    mockWhatsapp = d !== "new";
  }
}

const digits = (s: string) => s.replace(/\D/g, "");
const cleanIban = (s: string) => s.replace(/\s/g, "").toUpperCase();
const WRONG_CODE = "That code is not right. Check it and try again.";

export const affiliateService = {
  /** AF 6.5: values are admin settings, so the API serves them. */
  settings(): Promise<AffiliateSettings> {
    if (useMocks) return delay(DEFAULT_AFFILIATE_SETTINGS, 100);
    return api.get<AffiliateSettings>("/affiliate/settings");
  },

  /** Null means never joined. `demo` is honoured in mock mode only. */
  me(demo?: string | null): Promise<AffiliateProfile | null> {
    if (useMocks) {
      seed(demo);
      return delay(mockProfile);
    }
    return api.get<AffiliateProfile | null>("/affiliate/me");
  },

  /** AF 3.1.1: screens 1-2 are skipped when a +92 number is already verified by WhatsApp. */
  whatsappStatus(): Promise<WhatsappStatus> {
    if (useMocks) return delay({ verified: mockWhatsapp, phone: mockWhatsapp ? "+923331234567" : undefined });
    return api.get<WhatsappStatus>("/affiliate/whatsapp");
  },

  sendCode(phone10: string): Promise<CodeChallenge> {
    if (useMocks) {
      if (!/^3\d{9}$/.test(digits(phone10))) return fail(422, "BAD_PHONE", "Enter a Pakistani WhatsApp number.");
      if (digits(phone10) === affiliateTriggers.usedPhone) return fail(409, "PHONE_USED", AF_MESSAGES.ALREADY_USED("phone number"));
      return delay({ challengeId: "wa-1", resendAfterSeconds: AF.RESEND_SECONDS });
    }
    return api.post<CodeChallenge>("/affiliate/whatsapp/code", { phone: `+92${digits(phone10)}` });
  },

  verifyCode(challengeId: string, code: string): Promise<WhatsappStatus> {
    if (useMocks) {
      if (code === affiliateTriggers.wrongCode) return fail(400, "WRONG_CODE", WRONG_CODE);
      mockWhatsapp = true;
      return delay({ verified: true });
    }
    return api.post<WhatsappStatus>("/affiliate/whatsapp/verify", { challengeId, code });
  },

  /** AF 2.1, 2.2: the "already used" checks run here, after the person's own fields are valid. */
  join(d: JoinDetails): Promise<AffiliateProfile> {
    if (useMocks) {
      if (digits(d.cnic) === affiliateTriggers.usedCnic) return fail(409, "CNIC_USED", AF_MESSAGES.ALREADY_USED("CNIC"));
      if (cleanIban(d.iban) === affiliateTriggers.usedIban) return fail(409, "IBAN_USED", AF_MESSAGES.ALREADY_USED("bank account"));
      mockProfile = {
        ...demoProfile("active")!,
        cnic: digits(d.cnic),
        iban: cleanIban(d.iban),
        accountHolder: d.accountHolder.trim(),
        joinedAt: new Date().toISOString(),
        totals: { signedUp: 0, waiting: 0, ready: 0, paid: 0 },
        strikes: 0,
      };
      return delay(mockProfile);
    }
    return api.post<AffiliateProfile>("/affiliate/join", d);
  },

  referrals(cursor?: string): Promise<CursorPage<Referral>> {
    if (useMocks) return delay(paginate(mockProfile && mockProfile.totals.signedUp > 0 ? demoReferrals : [], cursor, AF.PAGE_SIZE));
    return api.get<CursorPage<Referral>>("/affiliate/referrals", { query: { cursor, limit: AF.PAGE_SIZE } });
  },

  payouts(): Promise<Payout[]> {
    if (useMocks) return delay(mockProfile && mockProfile.totals.paid > 0 ? demoPayouts : []);
    return api.get<Payout[]>("/affiliate/payouts");
  },

  /** AF 6.6.1: a fresh WhatsApp code is required; payouts are held afterwards. */
  requestBankChangeCode(): Promise<CodeChallenge> {
    if (useMocks) return delay({ challengeId: "wa-bank", resendAfterSeconds: AF.RESEND_SECONDS });
    return api.post<CodeChallenge>("/affiliate/bank/code");
  },

  changeBank(input: { iban: string; accountHolder: string; challengeId: string; code: string }, holdDays: number): Promise<AffiliateProfile> {
    if (useMocks) {
      if (input.code === affiliateTriggers.wrongCode) return fail(400, "WRONG_CODE", WRONG_CODE);
      if (cleanIban(input.iban) === affiliateTriggers.usedIban) return fail(409, "IBAN_USED", AF_MESSAGES.ALREADY_USED("bank account"));
      if (!mockProfile) return fail(404, "NOT_AFFILIATE", "You are not in the programme.");
      mockProfile = { ...mockProfile, iban: cleanIban(input.iban), accountHolder: input.accountHolder.trim(), bankHoldUntil: new Date(Date.now() + holdDays * 86_400_000).toISOString() };
      return delay(mockProfile);
    }
    return api.post<AffiliateProfile>("/affiliate/bank", input);
  },

  /** AF 6.7 */
  leave(): Promise<AffiliateProfile> {
    if (useMocks) {
      if (!mockProfile) return fail(404, "NOT_AFFILIATE", "You are not in the programme.");
      mockProfile = { ...mockProfile, state: "LEFT", left: { how: "SELF", at: new Date().toISOString() } };
      return delay(mockProfile);
    }
    return api.post<AffiliateProfile>("/affiliate/leave");
  },

  /** AF 8.8: one appeal per decision. Target is a Stop or one referral marked not genuine. */
  appeal(target: { kind: "STOP" } | { kind: "REFERRAL"; id: string }): Promise<{ ok: true }> {
    if (useMocks) {
      if (target.kind === "STOP" && mockProfile?.stop) mockProfile = { ...mockProfile, stop: { ...mockProfile.stop, appealed: true } };
      return delay({ ok: true as const });
    }
    return api.post<{ ok: true }>("/affiliate/appeals", target);
  },
};
