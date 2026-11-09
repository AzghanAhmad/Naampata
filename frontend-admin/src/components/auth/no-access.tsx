"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonClasses } from "@/components/ui";
import { firstAllowedHref } from "@/constants/nav";
import { usePermissions } from "@/hooks/use-permission";

export function NoAccess({ title = "You don't have access", description }: { title?: string; description?: string }) {
  const start = firstAllowedHref(usePermissions());
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-700">
          <Lock className="h-7 w-7" aria-hidden />
        </div>
        <h1 className="text-section-title">{title}</h1>
        <p className="mt-2 text-meta">
          {description ?? "Your roles do not include the permission this page needs. If you think this is wrong, ask a Super Admin to check your roles."}
        </p>
        <Link href={start === "/no-access" ? "/login" : start} className={buttonClasses("outline", "md", "mt-6")}>
          Go to your start page
        </Link>
      </div>
    </div>
  );
}
