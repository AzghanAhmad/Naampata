"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PasswordCard } from "@/features/account/password-card";
import { SessionsCard } from "@/features/account/sessions-card";
import { SignInMethodsCard } from "@/features/account/sign-in-methods-card";
import { useAuthStore } from "@/stores/auth.store";

/** AL 4.5 Password, Sign-in methods (AL 3.9A) and Where you're signed in (AL 4.6). */
export default function SecurityPage() {
  const user = useAuthStore((s) => s.user);
  if (!user) return null;
  return (
    <>
      <PageHeader title="Security" description="Your password, sign-in methods and devices." />
      <div className="space-y-6">
        <PasswordCard user={user} />
        <SignInMethodsCard user={user} />
        <SessionsCard />
      </div>
    </>
  );
}
