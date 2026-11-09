"use client";

import { PageHeader } from "@/components/layout/page-header";
import { NameCard } from "@/features/account/name-card";
import { EmailCard } from "@/features/account/email-card";
import { CountryCard } from "@/features/account/country-card";
import { PhoneCard } from "@/features/account/phone-card";
import { VerifyEmailCard } from "@/features/account/verify-email-card";
import { useAuthStore } from "@/stores/auth.store";

/** AL 4.5 account rows: name, email, country, phone. There is no public person profile (AL 9). */
export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  if (!user) return null;
  return (
    <>
      <PageHeader title="Profile" description="Your name, email, country and phone. Nobody can search for or view a profile of you." />
      <div className="space-y-6">
        {!user.emailVerified && <VerifyEmailCard />}
        <NameCard key={`${user.firstName}|${user.lastName}`} user={user} />
        <EmailCard user={user} />
        <CountryCard key={user.countryCode} user={user} />
        <PhoneCard user={user} />
      </div>
    </>
  );
}
