"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { Button, ButtonLink, CardSkeleton, ConfirmDialog, EmptyState, ErrorState, toast } from "@/components/ui";
import { userService } from "@/services/user.service";
import { formatDate } from "@/lib/format";
import type { FollowedListing } from "@/types/engagement";

export default function FollowingPage() {
  const qc = useQueryClient();
  const [target, setTarget] = useState<FollowedListing | null>(null);
  const following = useQuery({ queryKey: ["following"], queryFn: userService.following });
  const unfollow = useMutation({
    mutationFn: userService.unfollow,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["following"] }); toast.success(`Unfollowed ${target?.listingName}`); setTarget(null); },
  });

  return (
    <>
      <PageHeader title="Following" description="You'll hear about new offers, events and auctions from these businesses. They can see that you follow them." />
      {following.isLoading ? (
        <div className="space-y-3">{[1, 2].map((i) => <CardSkeleton key={i} lines={1} />)}</div>
      ) : following.isError ? (
        <ErrorState onRetry={() => following.refetch()} />
      ) : !following.data?.length ? (
        <div className="rounded-2xl border border-line bg-surface"><EmptyState title="You're not following anyone yet" description="Follow a business from its page to get its news." action={<ButtonLink href="/search?q=">Find businesses</ButtonLink>} /></div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {following.data.map((f) => (
            <li key={f.id} className="flex items-center gap-4 px-5 py-4">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-canvas">{f.logoUrl && <Image src={f.logoUrl} alt="" fill sizes="48px" className="object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <Link href={f.href} className="text-sm font-semibold hover:text-brand-700">{f.listingName}</Link>
                <p className="text-caption">{f.category} · {f.city} · since {formatDate(f.followedAt)}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTarget(f)}>Unfollow</Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} onConfirm={() => target && unfollow.mutate(target.id)} loading={unfollow.isPending} title={`Unfollow ${target?.listingName}?`} confirmLabel="Unfollow" />
    </>
  );
}
