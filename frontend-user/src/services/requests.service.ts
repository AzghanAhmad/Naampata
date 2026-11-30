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
}

export interface NewRequestInput {
  title: string;
  description: string;
  budget?: string;
  categoryId?: string;
  cityId?: string;
  countryCode?: string;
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
  const category = r.categoryId ? cats.find((c) => c.id === r.categoryId)?.name : undefined;
  const where: ConsumerRequest["where"] = r.cityId
    ? { kind: "CITIES", cities: [await cityName(r.cityId)] }
    : r.countryCode
      ? { kind: "COUNTRY", country: countries.find((c) => c.code === r.countryCode)?.name ?? r.countryCode }
      : { kind: "WORLDWIDE" };
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    categories: category ? [category] : [],
    budget: r.budget ?? undefined,
    where,
    photos: [],
    state: r.status === "OPEN" ? "LIVE" : "CLOSED",
    responses: 0,
    createdAt: r.createdAt,
    expiresAt: new Date(new Date(r.createdAt).getTime() + WEEK).toISOString(),
  };
}

const many = async (rows: ApiRequest[]) => Promise.all(rows.map(toRequest));

/** Requests against the real API: a customer's own posts, and the feed a business sees. */
export const requestsService = {
  async create(input: NewRequestInput): Promise<ConsumerRequest> {
    return toRequest(await api.post<ApiRequest>("/requests", input));
  },
  async mine(): Promise<ConsumerRequest[]> {
    return many((await api.page<ApiRequest>("/requests/mine", { query: { limit: 100 } })).items);
  },
  async close(id: string): Promise<void> {
    await api.patch(`/requests/${id}/close`);
  },
  /** Open requests matching the signed-in account's business (newest first). */
  async feed(): Promise<ConsumerRequest[]> {
    return many((await api.page<ApiRequest>("/requests/feed", { query: { limit: 100 } })).items);
  },
};
