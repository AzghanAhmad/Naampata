"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Card, CardBody, Checkbox, Field, Input, Notice, Skeleton } from "@/components/ui";
import { affiliateService } from "@/services/affiliate.service";
import { errorMessage } from "@/lib/api-client";
import { AF } from "@/constants/affiliate";
import { codeSchema, detailsSchema, formatCnic, phoneSchema, type DetailsForm } from "./validation";
import type { AffiliateProfile } from "@/types/affiliate";

type Step = "phone" | "code" | "details";

/** AF 3.1 / 4.1: three stand-alone screens; the link screen is the dashboard the parent shows once joined. */
export function JoinFlow({ onJoined }: { onJoined: (p: AffiliateProfile) => void }) {
  const wa = useQuery({ queryKey: ["affiliate-wa"], queryFn: affiliateService.whatsappStatus });
  const [step, setStep] = useState<Step>("phone");
  const [challengeId, setChallengeId] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    if (wa.data?.verified) setStep("details"); // AF 3.1.1
  }, [wa.data]);

  if (wa.isLoading) return <Skeleton className="h-64 w-full" />;
  return (
    <Card>
      <CardBody className="space-y-4">
        {step === "phone" && <PhoneStep onSent={(id, p) => { setChallengeId(id); setPhone(p); setStep("code"); }} />}
        {step === "code" && <CodeStep challengeId={challengeId} phone={phone} onVerified={() => setStep("details")} onBack={() => setStep("phone")} />}
        {step === "details" && <DetailsStep onJoined={onJoined} />}
      </CardBody>
    </Card>
  );
}

function PhoneStep({ onSent }: { onSent: (challengeId: string, phone: string) => void }) {
  const f = useForm({ resolver: zodResolver(phoneSchema), defaultValues: { phone: "" } });
  const send = useMutation({
    mutationFn: (v: { phone: string }) => affiliateService.sendCode(v.phone).then((c) => ({ c, phone: v.phone })),
    onSuccess: ({ c, phone }) => onSent(c.challengeId, phone),
    onError: (e) => f.setError("phone", { message: errorMessage(e) }),
  });
  return (
    <form onSubmit={f.handleSubmit((v) => send.mutate(v))} className="space-y-4" noValidate>
      <h2 className="text-section-title">Your WhatsApp number</h2>
      <Field label="WhatsApp number" htmlFor="af-phone" required error={f.formState.errors.phone?.message} hint="We send a code on WhatsApp, never by SMS.">
        <div className="flex gap-2">
          <span className="inline-flex h-10 items-center rounded-xl border border-line bg-canvas px-3 text-sm">+92</span>
          <Input id="af-phone" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="3XX XXXXXXX" invalid={!!f.formState.errors.phone} {...f.register("phone", { setValueAs: (v: string) => v.replace(/\D/g, "") })} />
        </div>
      </Field>
      <Button type="submit" loading={send.isPending}>Send code</Button>
    </form>
  );
}

function CodeStep({ challengeId, phone, onVerified, onBack }: { challengeId: string; phone: string; onVerified: () => void; onBack: () => void }) {
  const f = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });
  const [wait, setWait] = useState<number>(AF.RESEND_SECONDS);
  const [id, setId] = useState(challengeId);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const verify = useMutation({
    mutationFn: (v: { code: string }) => affiliateService.verifyCode(id, v.code),
    onSuccess: onVerified,
    onError: (e) => f.setError("code", { message: errorMessage(e) }),
  });
  const resend = useMutation({
    mutationFn: () => affiliateService.sendCode(phone),
    onSuccess: (c) => { setId(c.challengeId); setWait(c.resendAfterSeconds); },
    onError: (e) => f.setError("code", { message: errorMessage(e) }),
  });
  return (
    <form onSubmit={f.handleSubmit((v) => verify.mutate(v))} className="space-y-4" noValidate>
      <h2 className="text-section-title">Enter the code</h2>
      <Field label="6-digit code" htmlFor="af-code" required error={f.formState.errors.code?.message}>
        <Input id="af-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} invalid={!!f.formState.errors.code} {...f.register("code")} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" loading={verify.isPending}>Continue</Button>
        <Button variant="outline" onClick={() => resend.mutate()} disabled={wait > 0} loading={resend.isPending}>{wait > 0 ? `Resend in ${wait}s` : "Resend"}</Button>
        <Button variant="ghost" onClick={onBack}>Change number</Button>
      </div>
    </form>
  );
}

function DetailsStep({ onJoined }: { onJoined: (p: AffiliateProfile) => void }) {
  const f = useForm<DetailsForm>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { cnic: "", iban: "", accountHolder: "", over18: false, agreedPolicy: false },
  });
  const e = f.formState.errors;
  const join = useMutation({
    mutationFn: (v: DetailsForm) => affiliateService.join(v),
    onSuccess: onJoined,
    onError: (err: unknown) => {
      // One message at a time (AF 4.1.1): shown under the field it is about.
      const msg = errorMessage(err);
      f.setError(/CNIC/.test(msg) ? "cnic" : /bank account/.test(msg) ? "iban" : "root", { message: msg });
    },
  });
  const iban = f.watch("iban");
  const holder = f.watch("accountHolder");
  return (
    <form onSubmit={f.handleSubmit((v) => join.mutate(v))} className="space-y-4" noValidate>
      <h2 className="text-section-title">Your details</h2>
      <Field label="CNIC number" htmlFor="af-cnic" required error={e.cnic?.message} hint="13 digits. Dashes are added for you.">
        <Input id="af-cnic" inputMode="numeric" autoComplete="off" placeholder="12345-1234567-1" invalid={!!e.cnic} {...f.register("cnic", { onChange: (ev) => { ev.target.value = formatCnic(ev.target.value); } })} />
      </Field>
      <Field label="IBAN" htmlFor="af-iban" required error={e.iban?.message} hint="Starts with PK, 24 characters." count={{ value: iban.replace(/\s/g, "").length, max: AF.IBAN_LENGTH }}>
        <Input id="af-iban" autoComplete="off" maxLength={AF.IBAN_LENGTH + 6} invalid={!!e.iban} {...f.register("iban")} />
      </Field>
      <Field label="Account holder name" htmlFor="af-holder" required error={e.accountHolder?.message} hint="The name on the bank account." count={{ value: holder.length, max: AF.NAME_MAX }}>
        <Input id="af-holder" maxLength={AF.NAME_MAX} autoComplete="off" invalid={!!e.accountHolder} {...f.register("accountHolder")} />
      </Field>
      <div className="space-y-2">
        <Checkbox label="I am 18 or older" {...f.register("over18")} />
        {e.over18 && <p className="text-xs text-danger" role="alert">{e.over18.message}</p>}
        <Checkbox label={<>I agree to the <Link href="/affiliate-policy" target="_blank" className="underline">Affiliate Commission Policy</Link></>} {...f.register("agreedPolicy")} />
        {e.agreedPolicy && <p className="text-xs text-danger" role="alert">{e.agreedPolicy.message}</p>}
      </div>
      {e.root && <Notice tone="danger">{e.root.message}</Notice>}
      <Button type="submit" loading={join.isPending}>Join</Button>
    </form>
  );
}
