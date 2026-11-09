import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { SearchResults } from "@/types/search";
import { FEATURE_LABELS } from "@/constants/geo";
import { delay } from "./mock/delay";
import { accounts, items, listings } from "./mock/catalog";
import { matches } from "./mock/helpers";

/** AP 4.5: one box over phone, email, listing name, item title, account ID and city. */
export const searchService = {
  async search(q: string): Promise<SearchResults> {
    if (useMocks) {
      const needle = q.replace(/\s+/g, " ").trim();
      if (needle.length < 2) return delay({ accounts: [], listings: [], items: [] }, 100);
      const phoneish = needle.replace(/[\s-]/g, "");
      return delay({
        accounts: accounts
          .filter((a) => matches([a.displayName, a.email, a.id, a.city], needle) || a.phone.replace(/\s/g, "").includes(phoneish))
          .slice(0, 6)
          .map((a) => ({ id: a.id, title: a.displayName, subtitle: `${a.id} · ${a.phone} · ${a.city}`, href: `/accounts/${a.id}` })),
        listings: listings
          .filter((l) => matches([l.name, l.city, l.id], needle))
          .slice(0, 6)
          .map((l) => ({ id: l.id, title: l.name, subtitle: `${l.category} · ${l.city} · ${l.state}`, href: `/listings/${l.id}` })),
        items: items
          .filter((i) => matches([i.title, i.id], needle))
          .slice(0, 6)
          .map((i) => ({ id: i.id, title: i.title, subtitle: `${FEATURE_LABELS[i.type]} · ${i.listingName ?? "No listing"}`, href: `/items/${i.id}` })),
      }, 250);
    }
    return api.get<SearchResults>("/admin/search", { query: { q } });
  },
};
