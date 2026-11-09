import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { LoginPanel } from "@/features/auth/components/login-panel";
import { DemoAccounts } from "@/features/auth/components/demo-accounts";
import { BrandMark } from "@/components/layout/brand-mark";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="flex flex-col justify-between bg-navy-900 px-6 py-8 text-white lg:w-[420px] lg:px-10 lg:py-12">
        <BrandMark />
        <div className="mt-10 hidden lg:block">
          <ShieldCheck className="h-10 w-10 text-brand-500" aria-hidden />
          <p className="mt-4 text-2xl font-semibold tracking-tight">Internal operations panel</p>
          <p className="mt-3 text-sm leading-6 text-navy-100/70">
            For NAAMPATA staff only. Every sign-in, look and action is logged. Sessions end after 12 hours, or 30 minutes idle.
          </p>
        </div>
        <p className="mt-6 hidden text-xs text-navy-100/50 lg:block">Not linked from any public page.</p>
      </aside>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
            <Suspense>
              <LoginPanel />
            </Suspense>
          </div>
          <DemoAccounts />
        </div>
      </main>
    </div>
  );
}
