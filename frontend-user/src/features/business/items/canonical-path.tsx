"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ItemKind } from "@/types/item";
import { itemEditHref, itemHref } from "./item-paths";

/** An old /items/<id> link for an offer or event moves to its own section, so the sidebar and breadcrumb match. */
export function CanonicalPath({ kind, id, edit }: { kind: ItemKind; id: string; edit?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const query = useSearchParams().toString();
  useEffect(() => {
    const want = edit ? itemEditHref(kind, id) : itemHref(kind, id);
    if (pathname !== want) router.replace(query ? `${want}?${query}` : want);
  }, [pathname, kind, id, edit, query, router]);
  return null;
}
