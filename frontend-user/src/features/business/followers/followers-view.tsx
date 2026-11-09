"use client";

import { Users } from "lucide-react";
import { Card, CardSkeleton, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/lib/format";
import { useFollowers } from "../hooks/use-business";

/**
 * BL 4A.3.4–4A.3.9: display name and follow date only, read on screen. No export, no bulk search, no
 * message button — following is not consent to be contacted.
 */
export function FollowersView() {
  const q = useFollowers();
  return (
    <>
      <PageHeader title="Followers" description="People who asked to hear when you post an offer, event, auction or business opportunity." />
      {q.isPending ? <CardSkeleton lines={4} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="No followers yet" />
      ) : (
        <Card className="divide-y divide-line">
          {q.data.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <p className="font-medium" dir="auto">{f.displayName}</p>
              <p className="text-caption">Followed {formatDate(f.followedAt)}</p>
            </div>
          ))}
        </Card>
      )}
      <p className="mt-3 text-caption">Following is public and followers were told before they followed. You can&apos;t message someone because they follow you.</p>
    </>
  );
}
