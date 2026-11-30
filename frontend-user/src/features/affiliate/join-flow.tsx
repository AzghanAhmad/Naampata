"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button, Card, CardBody, Checkbox, Field, Input, Notice, PhoneInput } from "@/components/ui";
import { affiliateService } from "@/services/affiliate.service";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { errorMessage } from "@/lib/api-client";
import { AF } from "@/constants/affiliate";
import { detailsSchema, formatCnic, type DetailsForm } from "./validation";
import type { AffiliateProfile } from "@/types/affiliate";

/** Joining needs a verified account email (no phone codes). The WhatsApp number is entered with the details. */
export function JoinFlow({ onJoined }: { onJoined: (p: AffiliateProfile) => void }) {
  const user = useAuthStore((s) => s.user);
  return (
    <Card>
      <CardBody className="space-y-4">
        {user && !user.emailVerified ? <VerifyEmailNotice email={user.email} /> : <DetailsStep onJoined={onJoined} countryCode={user?.countryCode} />}
      </CardBody>
    </Card>
  );
}

function VerifyEmailNotice({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const resend = useMutation({ mutationFn: () => authService.resendVerification(email), onSuccess: () => setSent(true) });
  return (
    <div className="space-y-3">
      <h2 className="text-section-title">Verify your email first</h2>
      <Notice tone="warning">To join the programme, verify your email address. We sent a link to {email}.</Notice>
      {resend.isError && <Notice tone="danger">{errorMessage(resend.error)}</Notice>}
      {sent && <Notice tone="success">Sent. Check your inbox, then reload this page.</Notice>}
      <Button variant="outline" onClick={() => resend.mutate()} loading={resend.isPending}>Send again</Button>
    </div>
  );
}

function DetailsStep({ onJoined, countryCode }: { onJoined: (p: AffiliateProfile) => void; countryCode?: string }) {
  const f = useForm<DetailsForm>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { whatsapp: "", cnic: "", iban: "", accountHolder: "", over18: false, agreedPolicy: false },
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
      <Field label="WhatsApp number" htmlFor="af-phone" required error={e.whatsapp?.message} hint="Choose your country code. Used only to contact you.">
        <PhoneInput id="af-phone" value={f.watch("whatsapp")} onChange={(v) => f.setValue("whatsapp", v, { shouldValidate: f.formState.isSubmitted })} defaultCountry={countryCode} invalid={!!e.whatsapp} />
      </Field>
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
