"use client";

import { usePathname } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import { BusinessShell } from "@/features/business/components/business-shell";
import { ListYourBusiness } from "@/features/business/components/list-your-business";

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.role);
  const pathname = usePathname();
  if (pathname.startsWith("/account/business/new")) return <div className="container-page py-6 lg:py-8">{children}</div>;
  if (role !== "BUSINESS_OWNER") return <ListYourBusiness />;
  return <BusinessShell>{children}</BusinessShell>;
}
