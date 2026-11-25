export const DEFAULT_TIMEOUT_MS = 10_000;

export class HttpTimeoutError extends Error {}
export class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`Upstream responded with status ${status}`);
  }
}

/**
 * fetch with a hard timeout. Errors carry no URL on purpose: provider URLs can contain API keys, and an error
 * message that is logged or returned must never leak one.
 */
export async function fetchJson(url: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new HttpStatusError(res.status);
    return (await res.json()) as unknown;
  } catch (e) {
    if (e instanceof HttpStatusError) throw e;
    if ((e as Error)?.name === "AbortError") throw new HttpTimeoutError("Upstream request timed out");
    throw new Error("Upstream request failed");
  } finally {
    clearTimeout(timer);
  }
}
