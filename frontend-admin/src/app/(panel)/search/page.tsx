"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, Package, User } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card, CardHeader } from "@/components/ui";
import { searchService } from "@/services/search.service";
import type { SearchHit } from "@/types/search";

const GROUPS = [
  { key: "accounts", label: "Accounts", icon: User },
  { key: "listings", label: "Listings", icon: Building2 },
  { key: "items", label: "Items", icon: Package },
] as const;

function Results() {
  const q = useSearchParams().get("q") ?? "";
  const query = useQuery({ queryKey: ["search", q], queryFn: () => searchService.search(q), enabled: q.trim().length >= 2 });
  return (
    <>
      <PageHeader title="Search results" description={q ? `For “${q}”. Opening any result is logged as investigation access.` : "Type at least two characters in the search box."} />
      {q.trim().length >= 2 && (
        <QueryBoundary query={query} isEmpty={(d) => d.accounts.length + d.listings.length + d.items.length === 0} empty={{ title: "Nothing found", description: "Try a phone number, email, listing name, item title, account ID or city." }}>
          {(data) => (
            <div className="grid gap-6 lg:grid-cols-3">
              {GROUPS.map((g) => {
                const hits: SearchHit[] = data[g.key];
                const Icon = g.icon;
                return (
                  <Card key={g.key}>
                    <CardHeader title={`${g.label} (${hits.length})`} />
                    <ul className="divide-y divide-line">
                      {hits.length === 0 && <li className="px-5 py-4 text-meta">No {g.label.toLowerCase()}.</li>}
                      {hits.map((h) => (
                        <li key={h.id}>
                          <Link href={h.href} className="flex items-start gap-3 px-5 py-3 hover:bg-navy-50/60">
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                            <span className="min-w-0"><span className="block truncate text-sm font-medium">{h.title}</span><span className="block truncate text-caption">{h.subtitle}</span></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>
          )}
        </QueryBoundary>
      )}
    </>
  );
}

/** AP 4.5: not available to Support Agent or List Manager — gated on INVESTIGATE. */
export default function SearchPage() {
  return (
    <RequirePermission anyOf={["user.read", "business.read", "listing.read"]}>
      <Suspense>
        <Results />
      </Suspense>
    </RequirePermission>
  );
}
