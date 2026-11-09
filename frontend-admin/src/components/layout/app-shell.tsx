"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Menu } from "lucide-react";
import { useSessionStore } from "@/stores/session.store";
import { usePermission } from "@/hooks/use-permission";
import { clearSessionCookie } from "@/lib/session-cookie";
import { Sidebar } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";
import { GlobalSearch } from "./global-search";
import { BrandMark } from "./brand-mark";
import { SessionTimeout } from "./session-timeout";
import { DatabaseDownBanner } from "./database-down-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useSessionStore((s) => s.hydrated);
  const session = useSessionStore((s) => s.session);
  const preview = useSessionStore((s) => s.preview);
  const canSearch = usePermission("INVESTIGATE");
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);

  useEffect(() => {
    if (hydrated && !session) {
      clearSessionCookie();
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [hydrated, session, router, pathname]);

  if (!hydrated || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-busy>
        <Loader2 className="h-6 w-6 animate-spin text-muted" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button type="button" className="rounded-lg p-2 text-ink hover:bg-navy-50 lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="rounded-lg bg-navy-900 p-1 lg:hidden">
              <BrandMark compact />
            </div>
            <div className="flex flex-1 justify-center lg:justify-start">{canSearch && <GlobalSearch />}</div>
            <UserMenu />
          </div>
          {preview && (
            <div className="border-t border-brand-100 bg-brand-50 px-4 py-1.5 text-center text-xs font-medium text-brand-700 sm:px-6">
              Dev preview: showing the panel as <strong>{preview.roleName}</strong>. Use the account menu to stop.
            </div>
          )}
        </header>
        <MobileNav open={navOpen} onClose={closeNav} />
        <SessionTimeout />
        <DatabaseDownBanner />
        <main id="main" className="flex-1 py-6 sm:py-8">
          <div className="container-page">{children}</div>
        </main>
      </div>
    </div>
  );
}
