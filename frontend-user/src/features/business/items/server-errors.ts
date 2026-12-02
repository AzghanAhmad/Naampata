import type { UseFormReturn } from "react-hook-form";
import { ApiError } from "@/lib/api-client";
import type { ItemValues } from "../schemas/item.schema";

/** API field name -> the form field that shows it. */
const FIELD: Record<string, keyof ItemValues> = {
  title: "title", description: "description", images: "images", searchTerms: "searchTerms", details: "details",
  reachLevel: "reachPlaceId", reachPlace: "reachPlaceId", reachCountries: "reachPlaceId", reachCityOther: "reachCityOther",
  visibleFrom: "visibleFrom", visibleUntil: "visibleFrom", startsAt: "startsAt", endsAt: "endsAt",
};

/** Plain messages the API's own rules throw (listing-rules.ts) -> the field they are about. */
const RULES: [RegExp, keyof ItemValues][] = [
  [/start date and time|can.?t start before/i, "startsAt"],
  [/end must be after|end date and time/i, "endsAt"],
  [/visible-until|visible-from/i, "visibleFrom"],
  [/choose a city|one country/i, "reachPlaceId"],
  [/opportunity can stay open|opportunity needs a type/i, "endsAt"],
];

function friendly(field: string, message: string): string {
  if (/Date instance/i.test(message)) return "Enter a valid date and time.";
  if (/must be a URL/i.test(message)) return "One of the photos has an address we can't use. Remove it and add it again.";
  if (/must be shorter than/i.test(message)) return message.replace(/^\w+ /, "This ").replace(/^./, (c) => c.toUpperCase());
  if (/should not exist/i.test(message)) return `We couldn't save "${field}". Reload the page and try again.`;
  return message.charAt(0).toUpperCase() + message.slice(1);
}

/**
 * Puts the API's validation errors on the matching fields. Returns true when at least one field was marked,
 * so the caller can say "fix the highlighted fields" instead of showing a generic error.
 */
export function applyServerErrors(form: UseFormReturn<ItemValues>, err: unknown): boolean {
  if (!(err instanceof ApiError) || err.status !== 400) return false;
  const messages = Array.isArray(err.details) ? (err.details as unknown[]).filter((d): d is string => typeof d === "string") : [err.message];
  let first: keyof ItemValues | null = null;
  for (const m of messages) {
    const named = m.match(/^(?:each value in )?([A-Za-z]+)(?:\.\d+)?\b/)?.[1];
    const target = (named && FIELD[named]) || RULES.find(([re]) => re.test(m))?.[1];
    if (!target) continue;
    form.setError(target as "title", { type: "server", message: friendly(named ?? "", m) });
    first ??= target;
  }
  if (first) { try { form.setFocus(first as "title"); } catch { /* the field has no focusable input */ } }
  return first !== null;
}
