import type { Metadata } from "next";
import { AccountShell } from "@/features/account/account-shell";

/** Signed-in areas are never indexed; each page sets its own title. */
export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

export default function AccountRootLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
