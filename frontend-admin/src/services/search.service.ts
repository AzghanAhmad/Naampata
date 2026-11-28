import { api, ApiError } from "@/lib/api-client";
import type { SearchHit, SearchResults } from "@/types/search";
import { KIND_TO_TYPE, businessState, type BackendUserRef, type BusinessStatus, type ListingKind, type ListingStatus } from "./admin-mappers";
import { FEATURE_LABELS } from "@/constants/geo";

interface UserRow extends BackendUserRef {
  email: string;
  status: string;
}

interface BusinessRow {
  id: string;
  name: string;
  code: string;
  status: BusinessStatus;
  category: { name: string } | null;
  location: { cityName: string } | null;
}

interface ListingRow {
  id: string;
  title: string;
  kind: ListingKind;
  status: ListingStatus;
  business: { name: string };
}

const SEARCH_LIMIT = 6;

/** A search over one kind of record. A role without access to that kind simply gets no hits for it, never an error screen. */
async function hits<T>(path: string, q: string, toHit: (row: T) => SearchHit): Promise<SearchHit[]> {
  try {
    const page = await api.page<T>(path, { query: { search: q, limit: SEARCH_LIMIT } });
    return page.items.map(toHit);
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return [];
    throw e;
  }
}

/** AP 4.5: one box over accounts (name, email), businesses (name, code, owner email) and posts. */
export const searchService = {
  async search(q: string): Promise<SearchResults> {
    const needle = q.replace(/\s+/g, " ").trim();
    if (needle.length < 2) return { accounts: [], listings: [], items: [] };
    const [accounts, listings, items] = await Promise.all([
      hits<UserRow>("/admin/users", needle, (u) => ({ id: u.id, title: u.displayName, subtitle: `${u.email} · ${u.status.toLowerCase()}`, href: `/accounts/${u.id}` })),
      hits<BusinessRow>("/admin/businesses", needle, (b) => ({
        id: b.id,
        title: b.name,
        subtitle: `${b.category?.name ?? "Uncategorised"} · ${b.location?.cityName ?? "—"} · ${businessState(b.status)}`,
        href: `/listings/${b.id}`,
      })),
      hits<ListingRow>("/admin/listings", needle, (l) => ({
        id: l.id,
        title: l.title,
        subtitle: `${FEATURE_LABELS[KIND_TO_TYPE[l.kind]]} · ${l.business.name} · ${l.status.toLowerCase()}`,
        href: `/items/${l.id}`,
      })),
    ]);
    return { accounts, listings, items };
  },
};
