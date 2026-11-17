"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button, Card, CardBody, Checkbox, ErrorState, Field, Input, Notice, Skeleton, Textarea } from "@/components/ui";
import { DecidedByLine } from "@/features/legal/decided-by-line";
import { supportService } from "@/services/support.service";
import { errorMessage } from "@/lib/api-client";
import { COPYRIGHT_APPEAL_SENT_NOTE, COPYRIGHT_APPEAL_TICK, POLICY } from "@/constants/policy";

export default function AppealPage() {
  return <Suspense><AppealScreen /></Suspense>;
}

/**
 * Rulebook 3.10.8: shows the decision and reason, one required text box (1 to APPEAL_TEXT_MAX), "Send appeal".
 * 3.10.9 (R22/R27): a copyright removal also asks for postal address, phone and the good-faith tick-box.
 * Appeal stays usable in read-only use after "Not now" on a legal change (W33), so it never uses the post guard.
 */
function AppealScreen() {
  const item = useSearchParams().get("item") ?? "";
  const ctx = useQuery({ queryKey: ["appeal-context", item], queryFn: () => supportService.appealContext(item), enabled: !!item });
  const [text, setText] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [ticked, setTicked] = useState(false);
  const send = useMutation({ mutationFn: () => supportService.sendAppeal({ item, text: text.trim(), address: address.trim(), phone: phone.trim(), goodFaith: ticked }) });
  const copyright = ctx.data?.reason === "COPYRIGHT";
  const ready = text.trim().length > 0 && (!copyright || (address.trim() && phone.trim() && ticked));

  if (send.isSuccess)
    return (
      <Card><CardBody className="flex flex-col items-center py-10 text-center">
        <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
        <h2 className="mt-3 text-section-title">Appeal sent</h2>
        <Link href="/account/history" className="mt-3 text-sm font-medium text-brand-600 hover:underline">See History</Link>
      </CardBody></Card>
    );

  return (
    <>
      <PageHeader title="Appeal this decision" />
      {!item || ctx.isError ? <ErrorState onRetry={item ? () => ctx.refetch() : undefined} /> : ctx.isLoading || !ctx.data ? <Skeleton className="h-64 rounded-2xl" /> : (
        <Card><CardBody className="space-y-4">
          <div>
            <p className="text-sm font-semibold">{ctx.data.title}</p>
            <p className="text-meta">{ctx.data.reasonLabel}</p>
            <DecidedByLine decidedBy={ctx.data.decidedBy} />
          </div>
          {send.isError && <Notice tone="danger">{errorMessage(send.error)}</Notice>}
          <Field label="Your appeal" htmlFor="ap-text" required count={{ value: text.length, max: POLICY.APPEAL_TEXT_MAX }}>
            <Textarea id="ap-text" rows={6} maxLength={POLICY.APPEAL_TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {copyright && (
            <>
              <Field label="Postal address" htmlFor="ap-address" required count={{ value: address.length, max: POLICY.APPEAL_ADDRESS_MAX }}>
                <Input id="ap-address" autoComplete="street-address" maxLength={POLICY.APPEAL_ADDRESS_MAX} value={address} onChange={(e) => setAddress(e.target.value)} />
              </Field>
              <Field label="Phone number" htmlFor="ap-phone" required>
                <Input id="ap-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Checkbox id="ap-tick" checked={ticked} onChange={(e) => setTicked(e.target.checked)} label={COPYRIGHT_APPEAL_TICK} />
              <Notice tone="info">{COPYRIGHT_APPEAL_SENT_NOTE}</Notice>
            </>
          )}
          <div className="flex justify-end"><Button disabled={!ready} loading={send.isPending} onClick={() => send.mutate()}>Send appeal</Button></div>
        </CardBody></Card>
      )}
    </>
  );
}
