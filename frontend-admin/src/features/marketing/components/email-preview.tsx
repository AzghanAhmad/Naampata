"use client";

import { Fragment, useState } from "react";
import { Card, CardHeader, Tabs } from "@/components/ui";
import { cn } from "@/lib/cn";
import { isAllowedLink } from "../schemas/news-email.schema";

/**
 * PRD-02 4.1.2: every news email gets the unsubscribe line, the /privacy link and the lawyer's footer,
 * added automatically and not editable.
 * TODO(spec): the footer text is supplied by the lawyer; placeholder wording below.
 */
export const FIXED_FOOTER = [
  "You are getting this because you said yes to NAAMPATA news. Unsubscribe: https://naampata.com/unsubscribe",
  "Privacy: https://naampata.com/privacy",
  "NAAMPATA · [Registered address and legal footer supplied by the lawyer]",
];

const LINK = /(https?:\/\/[^\s)>\]]+)/g;

/** Links render as links only when they go to naampata.com; any other link shows struck through in red. */
function Inline({ text }: { text: string }) {
  const parts = text.split(LINK);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          isAllowedLink(p) ? (
            <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">{p}</a>
          ) : (
            <span key={i} className="text-danger line-through" title="Links may only go to naampata.com">{p}</span>
          )
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** "Plain text with headings and links" (AP 4.17): a line starting "# " or "## " is a heading. */
function HtmlBody({ body }: { body: string }) {
  const blocks = body.split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((block, i) => {
        const line = block.trim();
        if (line.startsWith("## ")) return <h3 key={i} className="text-base font-semibold"><Inline text={line.slice(3)} /></h3>;
        if (line.startsWith("# ")) return <h2 key={i} className="text-lg font-semibold"><Inline text={line.slice(2)} /></h2>;
        return <p key={i} className="whitespace-pre-wrap"><Inline text={block} /></p>;
      })}
    </div>
  );
}

/** What the plain-text part of the email carries: headings as capital lines, links as written. */
function plainText(body: string): string {
  return body
    .split("\n")
    .map((l) => (l.startsWith("## ") ? l.slice(3).toUpperCase() : l.startsWith("# ") ? l.slice(2).toUpperCase() : l))
    .join("\n");
}

type View = "html" | "plain";

export function EmailPreview({ subject, body }: { subject: string; body: string }) {
  const [view, setView] = useState<View>("html");
  return (
    <Card>
      <CardHeader
        title="Preview"
        description="Sent as an HTML email with a plain-text copy. The grey lines are added automatically and cannot be edited."
        action={<Tabs<View> variant="pill" value={view} onChange={setView} items={[{ value: "html", label: "HTML" }, { value: "plain", label: "Plain text" }]} />}
      />
      <div className="space-y-4 p-5">
        <p className="text-caption">Subject</p>
        <p className="-mt-3 text-base font-semibold">{subject || <span className="text-muted">No subject yet</span>}</p>
        <div className={cn("min-h-24 rounded-xl border border-line bg-canvas p-4 text-sm leading-6", view === "plain" && "font-mono text-[13px] whitespace-pre-wrap")}>
          {!body ? <span className="text-muted">No text yet</span> : view === "html" ? <HtmlBody body={body} /> : plainText(body)}
        </div>
        <div className="space-y-1 border-t border-dashed border-line pt-3 text-xs text-muted" aria-label="Fixed footer">
          {FIXED_FOOTER.map((l) => <p key={l}>{l}</p>)}
        </div>
      </div>
    </Card>
  );
}
