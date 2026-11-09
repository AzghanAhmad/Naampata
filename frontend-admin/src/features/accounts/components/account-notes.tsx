"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button, Card, CardBody, CardHeader, Field, Textarea } from "@/components/ui";
import { NOTE_MAX } from "@/constants/reasons";
import { formatDateTime } from "@/lib/format";
import type { AccountDetail } from "@/types/account";
import { useAddNote } from "../hooks/use-accounts";

const noteSchema = z.object({ text: z.string().trim().min(1, "Write a note").max(NOTE_MAX) });
type NoteForm = z.infer<typeof noteSchema>;

// TODO(spec): AP 4.6 lists "admin notes" but no permission row covers writing one; gated on INVESTIGATE.
export function AccountNotes({ account }: { account: AccountDetail }) {
  const { register, handleSubmit, watch, reset, formState } = useForm<NoteForm>({ resolver: zodResolver(noteSchema), defaultValues: { text: "" } });
  const add = useAddNote(account.id, () => reset({ text: "" }));
  const text = watch("text");
  return (
    <Card>
      <CardHeader title="Admin notes" description="Visible to admins only." />
      <CardBody className="space-y-4">
        <form onSubmit={handleSubmit((v) => add.mutate(v.text))} className="space-y-2" noValidate>
          <Field label="New note" htmlFor="note-text" count={{ value: text.length, max: NOTE_MAX }} error={formState.errors.text?.message}>
            <Textarea id="note-text" rows={3} maxLength={NOTE_MAX} {...register("text")} />
          </Field>
          <Button type="submit" size="sm" variant="navy" loading={add.isPending}>Add note</Button>
        </form>
        {account.notes.length === 0 ? (
          <p className="text-meta">No notes yet.</p>
        ) : (
          <ul className="space-y-3">
            {account.notes.map((n) => (
              <li key={n.id} className="rounded-xl bg-canvas px-4 py-3 text-sm">
                <p>{n.text}</p>
                <p className="mt-1 text-caption">{n.adminName} · {formatDateTime(n.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
