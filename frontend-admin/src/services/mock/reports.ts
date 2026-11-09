import type { PassiveReport } from "@/types/report";
import { hoursAgo } from "./helpers";
import { lists } from "./settings";

function inList(id: string, value: string) {
  return lists.find((l) => l.id === id)?.entries.some((e) => e.value.toLowerCase() === value.toLowerCase()) ?? false;
}

/** Rows for the passive reports that have no analytics section of their own (AP 4.15, BL 11.8, Rulebook 7.6.4). */
export function buildPassiveReport(slug: string): PassiveReport | null {
  const generatedAt = hoursAgo(5);
  switch (slug) {
    case "other-category":
      return {
        slug,
        generatedAt,
        tables: [
          { title: "Typed business types and their count towards 10 (BL 4.3.9)", columns: ["Typed business type", "Parent", "Live listings"], rows: [["Food truck", "Restaurants", 10], ["Dog groomer", "Salons", 7], ["Phone repair kiosk", "Electronics", 4], ["Vintage clothing", "Clothing", 3]], privateColumns: [2] },
          { title: "Categories the system made (BL 4.3.15)", columns: ["Category", "Parent", "Made"], rows: [["Food trucks", "Restaurants", "Today"]] },
          { title: "Switch? cards per new category (BL 4.3.12)", columns: ["Category", "Cards shown", "Switched", "Declined"], rows: [["Food trucks", 18, 11, 7]], privateColumns: [1, 2, 3] },
        ],
      };
    case "same-name":
      return {
        slug,
        generatedAt,
        tables: [{ title: "Listings sharing a name in one city", columns: ["Name", "City", "Listings"], rows: [["Royal Bakers", "Austin", 2], ["City Electronics", "Chicago", 3], ["Maple Kitchen", "Toronto", 2]] }],
      };
    case "typed-language": {
      const typed: [string, number][] = [["Tagalog", 14], ["Polish", 9], ["Arabic", 7], ["Haitian Creole", 3]];
      const pending = typed.filter(([name]) => !inList("business-languages", name));
      return {
        slug,
        generatedAt,
        tables: [{ title: "Languages typed that are not on the business-language list", columns: ["Typed language", "Listings"], rows: pending.map(([n, c]) => [n, c]), privateColumns: [1] }],
        rowActions: pending.map(([name]) => ({ kind: "add_language", value: name })),
      };
    }
    case "permanently-closed":
      return {
        slug,
        generatedAt,
        tables: [{ title: "Listings marked permanently closed (never public, never a queue)", columns: ["Listing", "City", "Category", "Weighted points", "Since"], rows: [["Hilltop Fabrics", "Dallas", "Clothing", 6, "12 days"], ["Liberty Autos", "Denver", "Car repair", 5, "3 days"]] }],
      };
    case "unsorted-products":
      return {
        slug,
        generatedAt,
        tables: [{ title: "Products the system could not file, most common first", columns: ["Product name", "Listings using it"], rows: [["cold brew", 60], ["phone case", 58], ["yoga mat", 56], ["brisket plate", 54], ["dog shampoo", 52], ["kids sneakers", 50], ["oil change", 48], ["gel manicure", 46]] }],
      };
    case "new-product-names": {
      const names: [string, number][] = [["cold brew", 14], ["brisket plate", 11], ["yoga mat", 10], ["bike tube", 8], ["candle set", 6]];
      return {
        slug,
        generatedAt,
        tables: [{ title: "Typed product names, most common first, with their count towards 10", columns: ["Product name", "Live listings", "Suggestion?"], rows: names.map(([n, c]) => [n, c, inList("product-suggestions", n) ? "Yes" : c >= 10 ? "Removed" : "Not yet"]) }],
        rowActions: names.map(([n]) => (inList("product-suggestions", n) ? { kind: "remove_suggestion", value: n } : null)),
      };
    }
    case "over-limit-ips":
      return {
        slug,
        generatedAt,
        tables: [
          {
            title: "IP addresses over a per-IP count today (kept 30 days; nothing was stopped)",
            columns: ["IP address", "Limit", "Count", "Accounts that used it"],
            rows: [["203.0.113.24", "GUEST_CONTACT_TAPS_PER_IP_DAY", 61, "acc-1003, acc-1011"], ["198.51.100.7", "COPYRIGHT_FORMS_PER_IP_DAY", 6, "Guest"], ["192.0.2.140", "IDENTICAL_TEXT_PER_DAY", 4, "acc-1019, acc-1020, acc-1021"]],
          },
        ],
      };
    default:
      return null;
  }
}
