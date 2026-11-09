"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, Briefcase, ClipboardList, Heart, MessageSquare, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink, Card, Notice, Skeleton } from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";
import { userService } from "@/services/user.service";
import { AL_TEXT } from "@/constants/auth";
import { chatService } from "@/services/chat.service";

export default function AccountOverviewPage() {
  const { user, role } = useAuthStore();
  const threads = useQuery({ queryKey: ["chats", "unread"], queryFn: () => chatService.threads("unread") });
  const saved = useQuery({ queryKey: ["saved"], queryFn: userService.saved });
  const following = useQuery({ queryKey: ["following"], queryFn: userService.following });
  const requests = useQuery({ queryKey: ["my-requests"], queryFn: userService.requests });
  if (!user) return null;

  const tiles = [
    { href: "/account/messages", label: "Unread messages", icon: <MessageSquare className="h-5 w-5" />, value: threads.data?.length },
    { href: "/account/requests", label: "Live requests", icon: <ClipboardList className="h-5 w-5" />, value: requests.data?.filter((r) => r.state === "LIVE").length },
    { href: "/account/saved", label: "Saved", icon: <Bookmark className="h-5 w-5" />, value: saved.data?.length },
    { href: "/account/following", label: "Following", icon: <Heart className="h-5 w-5" />, value: following.data?.length },
  ];

  return (
    <>
      <PageHeader title={`Hello, ${user.firstName}`} description="Your messages, requests and saved businesses in one place." />
      {/* AL 5.1: Unverified is read-only until the code is entered. */}
      {!user.emailVerified && <Notice tone="warning" title={AL_TEXT.verifyToPost} className="mb-6" action={<ButtonLink href="/account/profile" size="sm" variant="outline">Enter code</ButtonLink>}>You can browse, but posting, reviews and chat start once your email is verified.</Notice>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="group hover-pop rounded-2xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between text-muted">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-700">{t.icon}</span>
              <ArrowRight className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <p className="mt-4 text-2xl font-semibold">{t.value ?? <Skeleton className="h-7 w-10" />}</p>
            <p className="text-meta">{t.label}</p>
          </Link>
        ))}
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-col items-start justify-between gap-4 bg-navy-900 p-6 text-white sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500"><Briefcase className="h-5 w-5" /></span>
            <div>
              <p className="font-semibold">{role === "BUSINESS_OWNER" ? "Your business dashboard" : "Own a business?"}</p>
              <p className="text-sm text-slate-300">{role === "BUSINESS_OWNER" ? "Manage your listing, items, requests and reviews." : "List it free and reach people searching nearby."}</p>
            </div>
          </div>
          <ButtonLink href={role === "BUSINESS_OWNER" ? "/account/business" : "/account/business/new"}>{role === "BUSINESS_OWNER" ? "Open dashboard" : "List your business"}</ButtonLink>
        </div>
      </Card>
    </>
  );
}
