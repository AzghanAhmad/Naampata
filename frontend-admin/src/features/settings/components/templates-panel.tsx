"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Textarea } from "@/components/ui";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { formatDateTime } from "@/lib/format";
import type { Template } from "@/types/setting";
import { useTemplates, useUpdateTemplate } from "../hooks/use-settings";

function TemplateEditor({ template }: { template: Template }) {
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body);
  const [confirm, setConfirm] = useState(false);
  const save = useUpdateTemplate(() => setConfirm(false));
  const dirty = subject !== template.subject || body !== template.body;
  return (
    <Card>
      <CardHeader title={template.name} description={`${template.updatedAt ? `Last edited by ${template.updatedBy} · ${formatDateTime(template.updatedAt)}` : "Launch text, not edited yet"}${template.body.includes("{decided_by}") ? " · {decided_by} fills in “Decided automatically” or “Decided by a person” from the stored decision (S3)" : ""}`} />
      <CardBody className="space-y-3">
        <Field label="Subject" htmlFor={`${template.id}-subject`}>
          <Input id={`${template.id}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Text" htmlFor={`${template.id}-body`} hint="Placeholders in {braces} are filled in when sent.">
          <Textarea id={`${template.id}-body`} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Button size="sm" variant="navy" disabled={!dirty || !subject.trim() || !body.trim()} onClick={() => setConfirm(true)}>Save template</Button>
      </CardBody>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => save.mutate({ id: template.id, subject, body })} loading={save.isPending} title={`Save ${template.name}?`} description="Panel emails use fixed templates and never ask for passwords or payment. This edit is logged." confirmLabel="Save" />
    </Card>
  );
}

/** Rulebook 8.11.3: notification and email templates, including the come-back email. */
export function TemplatesPanel() {
  const query = useTemplates();
  return (
    <QueryBoundary query={query}>
      {(templates) => <div className="grid gap-4 lg:grid-cols-2">{templates.map((t) => <TemplateEditor key={t.id} template={t} />)}</div>}
    </QueryBoundary>
  );
}
