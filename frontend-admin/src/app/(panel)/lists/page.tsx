"use client";

import Link from "next/link";
import { ChevronRight, ListChecks } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card, Notice } from "@/components/ui";
import { useLists } from "@/features/settings/hooks/use-settings";
import { usePermissions } from "@/hooks/use-permission";
import { LIST_META } from "@/constants/lists";
import { useMocks } from "@/config/env";

const GROUPS = ["Content lists", "Domains", "Catalogue", "Categories"] as const;

export default function ListsHubPage() {
  const query = useLists();
  const held = usePermissions();
  return (
    <RequirePermission permission="settings.manage">
      <PageHeader title="Lists" description="Word lists, blocklists, catalogue lists and category lists. Every add, rename and remove is logged." />
      {useMocks && <Notice tone="warning" title="Sample data" className="mb-5">Demo mode: what you add or remove here is not saved on a server.</Notice>}
      <QueryBoundary query={query}>
        {(lists) => (
          <div className="space-y-6">
            {GROUPS.map((group) => {
              const metas = LIST_META.filter((m) => m.group === group && held.includes(m.permission));
              if (metas.length === 0) return null;
              return (
                <section key={group}>
                  <h2 className="mb-3 text-section-title">{group}</h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {metas.map((m) => {
                      const list = lists.find((l) => l.id === m.id);
                      if (!list) return null;
                      return (
                        <Link key={m.id} href={`/lists/${m.id}`} className="group">
                          <Card className="flex h-full items-start gap-3 p-4 transition-shadow group-hover:shadow-raised">
                            <span className="rounded-lg bg-navy-50 p-2 text-navy-700"><ListChecks className="h-4 w-4" aria-hidden /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold">{list.name}</span>
                              <span className="block text-caption">{list.description}</span>
                              <span className="mt-1 block text-xs text-muted">{list.entries.length} entries · {list.specRef}</span>
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted group-hover:text-brand-600" aria-hidden />
                          </Card>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
