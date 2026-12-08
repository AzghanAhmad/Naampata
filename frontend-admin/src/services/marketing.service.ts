import { api, ApiError } from "@/lib/api-client";
import type { AudienceKind, MarketingStatus, NewsEmail, NewsEmailInput, NewsEmailState } from "@/types/marketing";
import type { BackendActor } from "./admin-mappers";

/* ------------------------------------------------------------------------------------------------
 * The API's campaign (backend/src/marketing)
 * ---------------------------------------------------------------------------------------------- */

type CampaignStatus = "DRAFT" | "TESTED" | "SENDING" | "SENT" | "STOPPED";
type CampaignAudience = "ALL_OPTED_IN" | "COUNTRIES" | "BUSINESS_OWNERS" | "NON_BUSINESS_OWNERS";

interface Campaign {
  id: string;
  subject: string;
  body: string;
  audience: CampaignAudience;
  audienceCountries: string[];
  status: CampaignStatus;
  reachedCount: number;
  testSentAt: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastEditedAt?: string;
  createdBy?: BackendActor;
}

const STATE: Record<CampaignStatus, NewsEmailState> = { DRAFT: "Draft", TESTED: "Tested", SENDING: "Sending", SENT: "Sent", STOPPED: "Stopped" };
const KIND: Record<CampaignAudience, AudienceKind> = { ALL_OPTED_IN: "all", COUNTRIES: "countries", BUSINESS_OWNERS: "owners", NON_BUSINESS_OWNERS: "others" };
const AUDIENCE: Record<AudienceKind, CampaignAudience> = { all: "ALL_OPTED_IN", countries: "COUNTRIES", owners: "BUSINESS_OWNERS", others: "NON_BUSINESS_OWNERS" };

function toEmail(c: Campaign): NewsEmail {
  const started = c.status === "SENDING" || c.status === "SENT" || c.status === "STOPPED";
  return {
    id: c.id,
    subject: c.subject,
    body: c.body,
    audience: { kind: KIND[c.audience], countries: c.audienceCountries },
    state: STATE[c.status],
    sender: c.createdBy?.name ?? "—",
    createdAt: c.createdAt,
    updatedAt: c.lastEditedAt ?? c.updatedAt,
    testedAt: c.testSentAt,
    sentAt: c.sentAt,
    reached: started ? c.reachedCount : null,
  };
}

const bodyOf = (input: NewsEmailInput) => ({ subject: input.subject, body: input.body, audience: AUDIENCE[input.audience.kind], audienceCountries: input.audience.kind === "countries" ? input.audience.countries : [] });

async function getCampaign(id: string): Promise<NewsEmail> {
  return toEmail(await api.get<Campaign>(`/marketing/campaigns/${id}`));
}

/** Marketing Email (AP 4.17). */
export const marketingService = {
  async list(): Promise<NewsEmail[]> {
    const page = await api.page<Campaign>("/marketing/campaigns", { query: { limit: 50 } });
    return page.items.map(toEmail);
  },

  /** The emergency switch is the setting "marketing.paused"; the setting does not exist until the first pause, and roles without settings access see On. */
  async status(): Promise<MarketingStatus> {
    let paused = false;
    let pausedAt: string | null = null;
    try {
      const s = await api.get<{ value: unknown; updatedAt: string | null }>("/settings/marketing.paused");
      paused = s.value === true;
      pausedAt = paused ? s.updatedAt : null;
    } catch (e) {
      if (!(e instanceof ApiError && (e.status === 404 || e.status === 403))) throw e;
    }
    // NO BACKEND YET: the come-back email template and the automatic spam brake are not in the API.
    return { state: paused ? "Paused" : "On", pausedBy: null, pausedAt, pausedByBrake: false, comebackTemplate: "" };
  },

  /** How many accounts said yes for this saved email's group (the API counts for a saved campaign). */
  async estimate(id: string): Promise<number> {
    const p = await api.post<{ estimatedRecipients: number }>(`/marketing/campaigns/${id}/preview`);
    return p.estimatedRecipients;
  },

  /** Any edit returns the email to Draft; a new test is needed before Send (AP 5.6). */
  async save(id: string | null, input: NewsEmailInput): Promise<NewsEmail> {
    const saved = id ? await api.patch<Campaign>(`/marketing/campaigns/${id}`, bodyOf(input)) : await api.post<Campaign>("/marketing/campaigns", bodyOf(input));
    return toEmail(saved);
  },

  async sendTest(id: string): Promise<NewsEmail> {
    await api.post(`/marketing/campaigns/${id}/test`);
    return getCampaign(id);
  },

  /** The API refuses a send whose group changed since the admin confirmed the count: it needs the number the admin saw. */
  async send(id: string, expectedRecipients: number): Promise<NewsEmail> {
    await api.post(`/marketing/campaigns/${id}/send`, { confirm: true, expectedRecipients });
    return getCampaign(id);
  },

  async setPaused(paused: boolean, reason: string): Promise<MarketingStatus> {
    await api.post(paused ? "/marketing/pause" : "/marketing/restart", { reason });
    return this.status();
  },
};
