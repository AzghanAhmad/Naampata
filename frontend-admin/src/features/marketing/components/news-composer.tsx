"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Send, TestTube2 } from "lucide-react";
import { Badge, Button, Card, CardBody, CardHeader, Checkbox, ConfirmDialog, Field, Input, Notice, Radio, Textarea, toast } from "@/components/ui";
import { useCountries } from "@/features/places/hooks/use-places";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { MarketingStatus, NewsEmail } from "@/types/marketing";
import { BODY_MAX, SUBJECT_MAX, newsEmailSchema, type NewsEmailForm } from "../schemas/news-email.schema";
import { useEstimate, useNewsMutations } from "../hooks/use-marketing";
import { EmailPreview } from "./email-preview";

const AUDIENCES = [
  { value: "all", label: "All opted-in accounts" },
  { value: "countries", label: "One or more countries" },
  { value: "owners", label: "Business owners only (accounts that own a listing)" },
  { value: "others", label: "Everyone else only" },
] as const;

/** AP 4.17 / AP 3.9: write → preview → test to yourself → send → reach → second confirmation. */
export function NewsComposer({ status, onDone }: { status: MarketingStatus; onDone: () => void }) {
  const [email, setEmail] = useState<NewsEmail | null>(null);
  const [step, setStep] = useState<"none" | "first" | "second">("none");
  const [reach, setReach] = useState<number | null>(null);
  const { save, test, send } = useNewsMutations();
  const estimate = useEstimate();
  const countries = useCountries();
  const { register, control, handleSubmit, watch, formState, reset } = useForm<NewsEmailForm>({
    resolver: zodResolver(newsEmailSchema),
    defaultValues: { subject: "", body: "", audienceKind: "all", countries: [] },
  });
  const values = watch();
  // AP 5.6: any edit after the test returns the email to Draft and needs a new test.
  const testedAndUnchanged = email?.state === "Tested" && !formState.isDirty;
  const paused = status.state === "Paused";

  const persist = async (v: NewsEmailForm) => {
    const saved = await save.mutateAsync({ id: email?.id ?? null, input: { subject: v.subject, body: v.body, audience: { kind: v.audienceKind, countries: v.countries } } });
    setEmail(saved);
    reset(v);
    return saved;
  };

  const onTest = handleSubmit(async (v) => {
    const saved = await persist(v);
    const tested = await test.mutateAsync(saved.id);
    setEmail(tested);
  });

  const onSendClick = async () => {
    if (!email) return;
    if (paused) return toast.error("Send refused", "Marketing email is paused. Restart it first.");
    const n = await estimate.mutateAsync(email.id);
    if (n === 0) return toast.error("Send refused", "Nobody in this group has said yes to marketing email.");
    setReach(n);
    setStep("first");
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader
          title="New news email"
          action={email ? <Badge tone={email.state === "Tested" && !formState.isDirty ? "info" : "neutral"}>{formState.isDirty ? "Draft (edited)" : email.state}</Badge> : <Badge>Draft</Badge>}
        />
        <CardBody>
          <form onSubmit={handleSubmit(persist)} className="space-y-4" noValidate>
            {paused && <Notice tone="danger" title="Marketing email is paused. Restart it first.">You can still write and test; Send is refused while paused.</Notice>}
            <Field label="Subject" htmlFor="ne-subject" required count={{ value: values.subject.length, max: SUBJECT_MAX }} error={formState.errors.subject?.message}>
              <Input id="ne-subject" maxLength={SUBJECT_MAX} invalid={!!formState.errors.subject} {...register("subject")} />
            </Field>
            <Field label="Text" htmlFor="ne-body" required count={{ value: values.body.length, max: BODY_MAX }} error={formState.errors.body?.message} hint="Plain text with headings and links. Start a line with # or ## for a heading. Every link must start with https://naampata.com">
              <Textarea id="ne-body" rows={9} maxLength={BODY_MAX} invalid={!!formState.errors.body} {...register("body")} />
            </Field>
            <Field label="Who gets it" required error={formState.errors.audienceKind?.message ?? formState.errors.countries?.message}>
              <Controller
                control={control}
                name="audienceKind"
                render={({ field }) => (
                  <div className="space-y-2">
                    {AUDIENCES.map((a) => <Radio key={a.value} name="audience" label={a.label} checked={field.value === a.value} onChange={() => field.onChange(a.value)} />)}
                  </div>
                )}
              />
            </Field>
            {values.audienceKind === "countries" && (
              <Controller
                control={control}
                name="countries"
                render={({ field }) => (
                  <div className="grid gap-2 rounded-xl bg-canvas p-3 sm:grid-cols-2">
                    {countries.isPending && <p className="text-caption">Loading countries…</p>}
                    {countries.isError && <p className="text-caption text-danger">Could not load countries. Close and reopen this email to try again.</p>}
                    {countries.data?.map((c) => (
                      <Checkbox key={c.code} id={`ne-c-${c.code}`} label={c.name} checked={field.value.includes(c.code)} onChange={(e) => field.onChange(e.target.checked ? [...field.value, c.code] : field.value.filter((x) => x !== c.code))} />
                    ))}
                  </div>
                )}
              />
            )}
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button type="submit" variant="outline" loading={save.isPending && !test.isPending}>Save draft</Button>
              <Button type="button" variant="secondary" onClick={onTest} loading={test.isPending}>
                <TestTube2 className="h-4 w-4" aria-hidden /> Send test to myself
              </Button>
              <Button type="button" variant="primary" disabled={!testedAndUnchanged} onClick={onSendClick} loading={estimate.isPending}>
                <Send className="h-4 w-4" aria-hidden /> Send
              </Button>
            </div>
            <p className="text-caption">
              {testedAndUnchanged && email?.testedAt ? `Test sent ${formatDateTime(email.testedAt)}. Check your inbox before sending.` : "Send stays grey until a test has gone to your own address since the last edit."}
            </p>
          </form>
        </CardBody>
      </Card>
      <EmailPreview subject={values.subject} body={values.body} />

      <ConfirmDialog
        open={step === "first"}
        onClose={() => setStep("none")}
        onConfirm={() => setStep("second")}
        title="Ready to send?"
        description={reach !== null ? <>This news email will reach <strong>{formatNumber(reach)}</strong> people who said yes to marketing email. It is sent in the daytime window.</> : undefined}
        confirmLabel="Continue"
      />
      <ConfirmDialog
        open={step === "second"}
        onClose={() => setStep("none")}
        onConfirm={() =>
          email &&
          reach !== null &&
          send.mutate({ id: email.id, expectedRecipients: reach }, {
            onSuccess: () => {
              setStep("none");
              onDone();
            },
          })
        }
        loading={send.isPending}
        tone="danger"
        title="Send now? This cannot be undone."
        description={`Send to ${reach !== null ? formatNumber(reach) : "—"} recipients. Every other Super Admin is emailed a copy.`}
        confirmLabel="Send news email"
      />
    </div>
  );
}
