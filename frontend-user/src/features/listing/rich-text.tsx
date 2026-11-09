import { Fragment } from "react";

/**
 * BL Step 11 description format: bold, bullet lists and line breaks only, no images.
 * Stored as plain text with `**bold**` and lines starting "- "; rendered as React nodes, never as HTML,
 * so typed text can never inject markup.
 */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: { kind: "p" | "ul"; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    const bullet = /^\s*[-•]\s+/.test(line);
    const last = blocks[blocks.length - 1];
    const kind = bullet ? "ul" : "p";
    const content = bullet ? line.replace(/^\s*[-•]\s+/, "") : line;
    if (last && last.kind === kind) last.lines.push(content);
    else blocks.push({ kind, lines: [content] });
  }
  return (
    <div className={className} dir="auto">
      {blocks.map((b, i) =>
        b.kind === "ul" ? (
          <ul key={i} className="my-2 list-disc space-y-1 pl-5">
            {b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}
          </ul>
        ) : (
          <p key={i} className="whitespace-pre-line">
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
