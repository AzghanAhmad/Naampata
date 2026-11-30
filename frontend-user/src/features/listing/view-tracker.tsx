"use client";

import { useEffect } from "react";
import { api } from "@/lib/api-client";

const KEY = "naampata.viewerKey";

/** A random id for this browser, so repeat visits by a guest count once (the API ignores repeats for 30 minutes). */
function viewerKey(): string {
  try {
    let k = localStorage.getItem(KEY);
    if (!k) {
      k = crypto.randomUUID();
      localStorage.setItem(KEY, k);
    }
    return k;
  } catch {
    return crypto.randomUUID();
  }
}

/**
 * Counts one view of a public business page. The page itself comes from a cached server fetch, which cannot tell
 * visitors apart, so the browser reports the visit. The API skips the business's own team.
 */
export function ViewTracker({ businessId }: { businessId: string }) {
  useEffect(() => {
    // Signed-in visitors send their token (the API then knows who they are); guests are told apart by the key.
    void api.post(`/businesses/${businessId}/views`, undefined, { headers: { "x-viewer-key": viewerKey() } }).catch(() => undefined);
  }, [businessId]);
  return null;
}
