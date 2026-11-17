"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { BotChallenge, useBotChallenge } from "@/features/auth/bot-challenge";
import { authErrorText } from "@/features/auth/errors";
import { contactSchema, type ContactForm as Values } from "@/schemas/support.schema";
import { supportService, type ContactResult } from "@/services/support.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL } from "@/constants/auth";

// TODO(spec): AL 3.12 / AP 4.14 give no maximum for the name field; 100 matches the shared schema.
const NAME_MAX = 100;

/**
 * AL 3.12 / AL 4.7 Contact Us, fields exactly as AP 4.14: name, email, topic, subject (120), message (2,000).
 * Open to guests. Signed-in people have name and email pre-filled and the API attaches their account
 * ID from the session. One open ticket per email — a second message joins it. Replies come by email;
 * no reply time is promised (AP 4.14, PRD-04 5.3). The bot check appears only after rapid-fire attempts.
 */
export function ContactForm() {
  const user = useAuthStore((s) => s.user);
  const bot = useBotChallenge();
  const [result, setResult] = useState<ContactResult | null>(null);
  const { register, handleSubmit, watch, reset, setValue, formState } = useForm<Values>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", topic: "", subject: "", message: "" },
  });
  // AP 4.14: the list is admin data (SUPPORT_TOPICS), so it comes from the service with a built-in fallback.
  const topics = useQuery({ queryKey: ["support-topics"], queryFn: supportService.topics });
  const send = useMutation({
    mutationFn: (v: Values) => supportService.contact({ ...v, botToken: bot.consume() }),
    onSuccess: (r) => {
      setResult(r);
      reset();
    },
    onError: (err) => bot.handle(err),
  });

  useEffect(() => {
    if (user) {
      setValue("name", `${user.firstName} ${user.lastName}`);
      setValue("email", user.email);
    }
  }, [user, setValue, result]);

  if (result) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
        <h2 className="mt-3 text-section-title">We got your message.</h2>
        <p className="mt-1 text-meta">
          {result.joinedExisting ? "It was added to your open ticket " : "Your ticket number is "}
          <span className="font-semibold text-ink">{result.ticketNumber}</span>. We&apos;ll reply by email.
        </p>
        <Button variant="outline" className="mt-5" onClick={() => setResult(null)}>
          Send another message
        </Button>
      </div>
    );
  }

  const [name = "", email = "", subject = "", message = ""] = watch(["name", "email", "subject", "message"]);
  const e = formState.errors;
  return (
    <form noValidate onSubmit={handleSubmit((v) => send.mutate(v))} className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
      {send.isError && !bot.required && (
        <Notice tone="danger" title="Couldn't send your message">
          {authErrorText(send.error)}
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="c-name" required error={e.name?.message} count={{ value: name.length, max: NAME_MAX }}>
          <Input id="c-name" autoComplete="name" maxLength={NAME_MAX} invalid={!!e.name} {...register("name")} />
        </Field>
        <Field label="Email" htmlFor="c-email" required error={e.email?.message} count={{ value: email.length, max: AL.EMAIL_MAX }}>
          <Input id="c-email" type="email" autoComplete="email" maxLength={AL.EMAIL_MAX} invalid={!!e.email} {...register("email")} />
        </Field>
      </div>
      <Field label="Topic" htmlFor="c-topic" required error={e.topic?.message}>
        <Select id="c-topic" invalid={!!e.topic} {...register("topic")}>
          <option value="">Choose a topic</option>
          {topics.data?.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
      </Field>
      <Field label="Subject" htmlFor="c-subject" required error={e.subject?.message} count={{ value: subject.length, max: AL.CONTACT_SUBJECT_MAX }}>
        <Input id="c-subject" maxLength={AL.CONTACT_SUBJECT_MAX} invalid={!!e.subject} {...register("subject")} />
      </Field>
      <Field label="Message" htmlFor="c-message" required error={e.message?.message} count={{ value: message.length, max: AL.CONTACT_MESSAGE_MAX }}>
        <Textarea id="c-message" rows={6} maxLength={AL.CONTACT_MESSAGE_MAX} invalid={!!e.message} {...register("message")} />
      </Field>
      <BotChallenge challenge={bot} />
      <div className="flex items-center justify-between gap-4">
        <p className="text-caption">We&apos;ll reply by email.</p>
        <Button type="submit" loading={send.isPending} disabled={bot.required && !bot.token}>
          Send message
        </Button>
      </div>
    </form>
  );
}
