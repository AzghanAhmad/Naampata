"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store";
import { businessService } from "@/services/business.service";
import { BusinessShell } from "@/features/business/components/business-shell";
import { ListYourBusiness } from "@/features/business/components/list-your-business";
import { ErrorState, Skeleton } from "@/components/ui";

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.role);
  const status = useAuthStore((s) => s.status);
  const patchUser = useAuthStore((s) => s.patchUser);
  const pathname = usePathname();
  const isNew = pathname.startsWith("/account/business/new");

  // The API is the source of truth for "does this account own a business": ask it when the session does not say so.
  const probe = useQuery({
    queryKey: ["business", "mine-id"],
    queryFn: businessService.mineId,
    enabled: status === "authenticated" && role !== "BUSINESS_OWNER" && !isNew,
    staleTime: 30_000,
  });
  useEffect(() => {
    if (probe.data) patchUser({ listingId: probe.data });
  }, [probe.data, patchUser]);

  if (isNew) return <div className="container-page py-6 lg:py-8">{children}</div>;
  if (role !== "BUSINESS_OWNER") {
    if (status === "loading" || probe.isLoading) return <div className="container-page space-y-3 py-8"><Skeleton className="h-8 w-64" /><Skeleton className="h-40" /></div>;
    if (probe.isError) return <div className="container-page py-8"><ErrorState onRetry={() => probe.refetch()} /></div>;
    return <ListYourBusiness />;
  }
  return <BusinessShell>{children}</BusinessShell>;
}
