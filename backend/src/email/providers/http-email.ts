/** Replies go to the support inbox, never to the (possibly personal) sending account. */
export const DEFAULT_REPLY_TO = "support@naampata.com";

/** Shared by the API-based email providers: one JSON POST with a timeout, and an error that never contains the key. */
export async function postJson(url: string, headers: Record<string, string>, body: unknown, provider: string): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...headers }, body: JSON.stringify(body), signal: controller.signal });
    if (!res.ok) {
      let detail = "";
      try {
        const j = (await res.json()) as { message?: string; error?: string };
        detail = j.message ?? j.error ?? "";
      } catch {
        /* non-JSON error body */
      }
      throw new Error(`${provider} answered ${res.status}${detail ? `: ${detail}` : ""}`);
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error(`${provider} did not answer within 10 seconds`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** "NAAMPATA <no-reply@example.com>" -> { name, email }. A bare address has no name. */
export function parseSender(from: string): { name?: string; email: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: from.trim() };
}
