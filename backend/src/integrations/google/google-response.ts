export interface GoogleResult {
  title: string;
  snippet: string;
  link: string;
  displayLink: string;
}

export interface GoogleSearchPage {
  total: number;
  results: GoogleResult[];
}

const MAX_TITLE = 200;
const MAX_SNIPPET = 500;
const MAX_LINK = 2048;
const MAX_RESULTS = 10;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Strips tags and control characters: the snippet is third-party text and must not carry markup to our clients. */
function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function safeLink(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_LINK) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null; // no javascript: or data: links
  } catch {
    return null;
  }
}

/** Hand-written validator (no schema library): keeps only well-formed results, drops the rest. */
export function sanitiseGoogleResponse(raw: unknown): GoogleSearchPage {
  if (!isRecord(raw)) throw new Error("Unexpected search response");
  const items = Array.isArray(raw["items"]) ? (raw["items"] as unknown[]) : [];
  const results: GoogleResult[] = [];
  for (const item of items.slice(0, MAX_RESULTS)) {
    if (!isRecord(item)) continue;
    const link = safeLink(item["link"]);
    const title = clean(item["title"], MAX_TITLE);
    if (!link || !title) continue;
    results.push({ title, snippet: clean(item["snippet"], MAX_SNIPPET), link, displayLink: clean(item["displayLink"], 100) });
  }
  const info = isRecord(raw["searchInformation"]) ? raw["searchInformation"] : {};
  const total = Number(info["totalResults"]);
  return { total: Number.isFinite(total) && total >= 0 ? Math.floor(total) : results.length, results };
}
