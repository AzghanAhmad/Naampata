"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { CardSkeleton, ErrorState, Notice, toast } from "@/components/ui";
import { affiliateService } from "@/services/affiliate.service";
import { useMocks } from "@/config/env";
import { errorMessage } from "@/lib/api-client";
import { JoinFlow } from "@/features/affiliate/join-flow";
import { LinkCard } from "@/features/affiliate/link-card";
import { DetailsCard, LeaveSection, PayoutsList, ReferralsTable, StateNotice, Totals } from "@/features/affiliate/sections";
import type { AffiliateProfile } from "@/types/affiliate";

function AffiliateArea() {
  const qc = useQueryClient();
  // Mock mode only: ?demo=active|stopped|removed|left|new picks a demo record.
  const param = useSearchParams().get("demo");
  const demo = useMocks ? param : null;
  const settings = useQuery({ queryKey: ["affiliate-settings"], queryFn: affiliateService.settings });
  const me = useQuery({ queryKey: ["affiliate-me", demo], queryFn: () => affiliateService.me(demo) });
  const set = (p: AffiliateProfile) => qc.setQueryData(["affiliate-me", demo], p);
  const appeal = useMutation({
    mutationFn: () => affiliateService.appeal({ kind: "STOP" }),
    onSuccess: () => { toast.success("Appeal sent", "We will decide within 7 days."); void me.refetch(); },
    onError: (e) => toast.error("Could not send the appeal", errorMessage(e)),
  });

  const header = <PageHeader title="Earn with NAAMPATA" description="Share your link. When a business you referred buys the Paid Plan, you are paid by bank transfer." />;
  if (me.isLoading || settings.isLoading) return <>{header}<div className="space-y-3"><CardSkeleton /><CardSkeleton /></div></>;
  if (me.isError || settings.isError || !settings.data) return <>{header}<ErrorState onRetry={() => { void me.refetch(); void settings.refetch(); }} /></>;

  const s = settings.data;
  const p = me.data;
  if (!s.enabled && (!p || p.state !== "ACTIVE")) return <>{header}<Notice tone="info">{"The affiliate programme has ended. Money already earned will still be paid after its waiting period."}</Notice></>;

  // Never joined, or Left: may (re)join with a new link (AF 5.1.1).
  if (!p || p.state === "LEFT") {
    return (
      <>
        {header}
        <div className="space-y-4">
          {p && <StateNotice p={p} s={s} onAppeal={() => {}} appealing={false} />}
          <JoinFlow onJoined={set} />
        </div>
      </>
    );
  }

  const active = p.state === "ACTIVE";
  return (
    <>
      {header}
      <div className="space-y-6">
        <StateNotice p={p} s={s} onAppeal={() => appeal.mutate()} appealing={appeal.isPending} />
        {active && <LinkCard link={p.link} settings={s} />}
        <Totals p={p} />
        <ReferralsTable s={s} canAppeal={p.state !== "REMOVED"} />
        <PayoutsList s={s} />
        <DetailsCard p={p} s={s} canEdit={active} />
        {active && <LeaveSection onLeft={() => void me.refetch()} />}
      </div>
    </>
  );
}

export default function AffiliatePage() {
  return <Suspense><AffiliateArea /></Suspense>;
}
