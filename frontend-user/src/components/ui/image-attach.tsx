"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/cn";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
// TODO(spec): the exact size limit is set in Rulebook 7.3 / Safety Plan; 10 MB is a working value.
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

export interface Attachment {
  file: File;
  url: string;
}

/** Picks photos from the device, checks type, size and count, and keeps previews until sent or removed. */
export function useImageAttachments(max: number, maxBytes: number = IMAGE_MAX_BYTES) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<Attachment[]>([]);
  ref.current = items;

  useEffect(() => () => ref.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  function add(list: FileList | null) {
    if (!list) return;
    const next = [...items];
    let problem: string | null = null;
    for (const file of Array.from(list)) {
      if (!IMAGE_TYPES.includes(file.type)) problem = "Photos must be JPG, PNG or WebP.";
      else if (file.size > maxBytes) problem = `Each photo must be ${Math.round(maxBytes / 1048576)} MB or smaller.`;
      else if (next.length >= max) problem = `You can attach up to ${max} photos.`;
      else next.push({ file, url: URL.createObjectURL(file) });
    }
    setItems(next);
    setError(problem);
  }
  function remove(index: number) {
    setItems((cur) => {
      URL.revokeObjectURL(cur[index]?.url);
      return cur.filter((_, i) => i !== index);
    });
    setError(null);
  }
  function clear() {
    items.forEach((i) => URL.revokeObjectURL(i.url));
    setItems([]);
    setError(null);
  }
  return { items, files: items.map((i) => i.file), error, add, remove, clear, full: items.length >= max };
}

export function AttachButton({ onPick, disabled, label = "Attach photos", multiple = true }: { onPick: (files: FileList | null) => void; disabled?: boolean; label?: string; multiple?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple={multiple}
        hidden
        onChange={(e) => {
          onPick(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:bg-navy-50 hover:text-ink disabled:opacity-50"
      >
        <ImagePlus className="h-5 w-5" />
      </button>
    </>
  );
}

export function AttachmentStrip({ items, onRemove, className }: { items: Attachment[]; onRemove: (index: number) => void; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="Photos to send">
      {items.map((it, i) => (
        <li key={it.url} className="relative h-16 w-16 overflow-hidden rounded-xl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
          <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onRemove(i)} className="absolute top-0.5 right-0.5 rounded-full bg-navy-900/80 p-0.5 text-white hover:bg-navy-900">
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
