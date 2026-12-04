import { api } from "@/lib/api-client";
import { categoryService } from "./category.service";
import { geoService } from "./geo.service";
import type { ApiCity } from "./api-types";
import type { ConsumerRequest } from "@/types/engagement";

/** `/requests` as the API returns it. */
export interface ApiRequest {
  id: string;
  title: string;
  description: string;
  categoryId: string | null;
  cityId: string | null;
  countryCode: string | null;
  budget: string | null;
  status: "OPEN" | "CLOSED";
  createdAt: string;
  scope?: "LOCAL" | "NATIONAL" | "INTERNATIONAL";
  categoryIds?: string[];
  cityIds?: string[];
  radiusKm?: number | null;
  matchedCount?: number;
  responseCount?: number;
  expiresAt?: string | null;
  photos?: string[];
  editedAt?: string | null;
  /** Business feed only. */
  wider?: boolean;
  unseen?: boolean;
  detailsLocked?: boolean;
  photoCount?: number;
  matchState?: "NEW" | "RESPONDED" | "DISMISSED";
  threadId?: string | null;
}

export interface NewRequestInput {
  title: string;
  description: string;
  budget?: string;
  categoryId?: string;
  categoryIds?: string[];
  cityId?: string;
  cityIds?: string[];
  countryCode?: string;
  scope?: "LOCAL" | "NATIONAL" | "INTERNATIONAL";
  radiusKm?: number;
  /** Up to 3 URLs from `uploadService.image`. */
  photos?: string[];
}

const WEEK = 7 * 86_400_000;
const cityNames = new Map<string, Promise<string>>();

function cityName(id: string): Promise<string> {
  let p = cityNames.get(id);
  if (!p) {
    p = api.get<ApiCity>(`/places/cities/${id}`, { anonymous: true }).then((c) => c.name).catch(() => { cityNames.delete(id); return "Your city"; });
    cityNames.set(id, p);
  }
  return p;
}

async function toRequest(r: ApiRequest): Promise<ConsumerRequest> {
  const [cats, countries] = await Promise.all([categoryService.all().catch(() => []), geoService.countries().catch(() => [])]);
  const catIds = r.categoryIds?.length ? r.categoryIds : r.categoryId ? [r.categoryId] : [];
  const cityIds = r.cityIds?.length ? r.cityIds : r.cityId ? [r.cityId] : [];
  const categories = catIds.map((id) => cats.find((c) => c.id === id)?.name).filter((n): n is string => !!n);
  const scope = r.scope ?? (cityIds.length ? "LOCAL" : r.countryCode ? "NATIONAL" : "INTERNATIONAL");
  const where: ConsumerRequest["where"] =
    scope === "LOCAL" && cityIds.length
      ? { kind: "CITIES", cities: await Promise.all(cityIds.map(cityName)), radiusKm: r.radiusKm ?? undefined }
      : scope === "NATIONAL" && r.countryCode
        ? { kind: "COUNTRY", country: countries.find((c) => c.code === r.countryCode)?.name ?? r.countryCode }
        : { kind: "WORLDWIDE" };
  const expiresAt = r.expiresAt ?? new Date(new Date(r.createdAt).getTime() + WEEK).toISOString();
  // OPEN means matching ran and the request is live; it stays Live until closed or past its 7 days.
  const state: ConsumerRequest["state"] = r.status === "CLOSED" ? "CLOSED" : new Date(expiresAt).getTime() <= Date.now() ? "EXPIRED" : "LIVE";
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    categories,
    budget: r.budget ?? undefined,
    where,
    photos: r.photos ?? [],
    edited: !!r.editedAt || undefined,
    countryCode: r.countryCode ?? undefined,
    photoCount: r.photoCount ?? r.photos?.length ?? 0,
    detailsLocked: r.detailsLocked || undefined,
    wider: r.wider || undefined,
    unseen: r.unseen || undefined,
    state,
    responses: r.responseCount ?? 0,
    matchedCount: r.matchedCount ?? 0,
    createdAt: r.createdAt,
    expiresAt,
    responded: r.matchState === "RESPONDED" || undefined,
    dismissed: r.matchState === "DISMISSED" || undefined,
    threadId: r.threadId ?? undefined,
  };
}

const many = async (rows: ApiRequest[]) => Promise.all(rows.map(toRequest));

/** Requests against the real API: a customer's own posts, and the feed a business sees. */
export const requestsService = {
  async create(input: NewRequestInput): Promise<ConsumerRequest> {
    return toRequest(await api.post<ApiRequest>("/requests", input));
  },
  /** Edit my open request; matching is re-run on the server and the request is marked Edited. */
  async update(id: string, input: NewRequestInput): Promise<ConsumerRequest> {
    return toRequest(await api.patch<ApiRequest>(`/requests/${id}`, input));
  },
  async mine(): Promise<ConsumerRequest[]> {
    return many((await api.page<ApiRequest>("/requests/mine", { query: { limit: 100 } })).items);
  },
  async close(id: string): Promise<void> {
    await api.patch(`/requests/${id}/close`);
  },
  /** Requests matched to the signed-in account's business (newest first), by tab. */
  async feed(tab: "NEW" | "RESPONDED" | "CLOSED" | "DISMISSED" | "SENT" = "NEW"): Promise<ConsumerRequest[]> {
    return many((await api.page<ApiRequest>("/requests/feed", { query: { limit: 100, tab } })).items);
  },
  /** How many delivered requests the business has not opened yet (sidebar badge). */
  async unread(): Promise<number> {
    return (await api.get<{ count: number }>("/requests/feed/unread")).count;
  },
  async markSeen(): Promise<void> {
    await api.post("/requests/feed/seen", {});
  },
  /** Answer a matched request: opens a chat with the poster. */
  async respond(id: string, message: string): Promise<{ threadId: string }> {
    return api.post<{ threadId: string }>(`/requests/${id}/respond`, { message });
  },
  async dismiss(id: string): Promise<void> {
    await api.post(`/requests/${id}/dismiss`, {});
  },
  async restore(id: string): Promise<void> {
    await api.post(`/requests/${id}/restore`, {});
  },
};
