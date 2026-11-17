"use client";

import { useState } from "react";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Checkbox, Field, Input, Textarea } from "@/components/ui";
import { useFileCopyrightNotice } from "../hooks/use-support";

// TODO(spec): AP 4.14 asks for "a reason" but gives no fixed list; two launch reasons stand in.
const REASONS = ["Complete notice received by email", "Complete notice received by post"] as const;

/** AP 4.14 / R28: Super Admin files a complaint for a notice that did not come through the /copyright form. */
export function CopyrightNoticeDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [what, setWhat] = useState("");
  const [ticked, setTicked] = useState(false);
  const file = useFileCopyrightNotice(onClose);
  const complete = name.trim() && /\S+@\S+\.\S+/.test(email) && link.trim() && what.trim() && ticked;

  return (
    <ReasonDialog
      open
      onClose={onClose}
      title="File a copyright report for a notice"
      description="Only when the notice is complete. An incomplete notice is answered by hand with the link to the form. The system handles this exactly like a form complaint, except no email code is sent; the sender gets the “complaint is filed” email."
      reasons={REASONS}
      noteRequired
      noteLabel="Typed reason"
      confirmLabel="File"
      pending={file.isPending}
      confirmDisabled={!complete}
      onConfirm={(v) => file.mutate({ senderName: name.trim(), senderEmail: email.trim(), link: link.trim(), whatCopiedAndWhy: what.trim(), statementsTicked: ticked, reason: [v.reason, v.note].filter(Boolean).join(": ") })}
    >
      <Field label="Sender's name" htmlFor="cn-name" required><Input id="cn-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Sender's email" htmlFor="cn-email" required><Input id="cn-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="NAAMPATA link" htmlFor="cn-link" required><Input id="cn-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://naampata.com/…" /></Field>
      <Field label="What was copied, and why it is theirs" htmlFor="cn-what" required><Textarea id="cn-what" rows={3} value={what} onChange={(e) => setWhat(e.target.value)} /></Field>
      <Checkbox checked={ticked} onChange={(e) => setTicked(e.target.checked)} label="The notice contains the good-faith, accuracy and perjury statements" />
    </ReasonDialog>
  );
}
