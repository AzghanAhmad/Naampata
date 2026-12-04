"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui";
import { MediaImg } from "@/components/media-img";
import { errorMessage } from "@/lib/api-client";
import { LIMITS } from "@/constants/limits";
import { uploadService } from "@/services/upload.service";

interface Item {
  key: string;
  /** Local preview while uploading, then the uploaded URL. */
  preview: string;
  url?: string;
  error?: string;
}

const ACCEPT = "image/jpeg,image/png,image/webp";

/** Optional photos on a Request: up to 3 (JPEG, PNG or WebP, 5 MB each), uploaded straight away through `POST /uploads`. */
export function RequestPhotos({ value, onChange, onBusyChange }: { value: string[]; onChange: (urls: string[]) => void; onBusyChange?: (busy: boolean) => void }) {
  const max = LIMITS.request.photos;
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>(() => value.map((url) => ({ key: url, preview: url, url })));
  const [note, setNote] = useState<string | null>(null);

  const publish = (next: Item[]) => {
    setItems(next);
    onChange(next.filter((i) => i.url).map((i) => i.url!));
    onBusyChange?.(next.some((i) => !i.url && !i.error));
  };

  const pick = async (files: FileList | null) => {
    setNote(null);
    if (!files?.length) return;
    const room = max - items.filter((i) => !i.error).length;
    const chosen = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > chosen.length) setNote(`You can add up to ${max} photos.`);
    let current = [...items.filter((i) => !i.error)];
    const added = chosen.map((f) => ({ f, item: { key: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`, preview: URL.createObjectURL(f) } as Item }));
    current = [...current, ...added.map((a) => a.item)];
    publish(current);
    await Promise.all(
      added.map(async ({ f, item }) => {
        try {
          const { url } = await uploadService.image(f);
          current = current.map((i) => (i.key === item.key ? { ...i, url } : i));
        } catch (e) {
          current = current.map((i) => (i.key === item.key ? { ...i, error: errorMessage(e, "Could not upload this photo.") } : i));
        }
        publish(current);
      }),
    );
    if (input.current) input.current.value = "";
  };

  const remove = (key: string) => publish(items.filter((i) => i.key !== key));
  const count = items.filter((i) => !i.error).length;

  return (
    <div>
      <p className="text-label">Photos <span className="font-normal text-muted">(optional, up to {max})</span></p>
      <p className="mt-1 text-meta">A photo helps businesses give you an accurate quote. JPG, PNG or WebP, up to 5 MB each.</p>
      {items.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {items.map((i) => (
            <li key={i.key} className="relative">
              <div className={i.error ? "h-24 w-24 overflow-hidden rounded-xl border border-danger" : "h-24 w-24 overflow-hidden rounded-xl border border-line"}>
                <MediaImg src={i.preview} alt="Photo for your request" className="h-full w-full object-cover" />
                {!i.url && !i.error && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/70" role="status" aria-label="Uploading">
                    <Loader2 className="h-5 w-5 animate-spin text-brand-600" aria-hidden />
                  </span>
                )}
              </div>
              <button type="button" onClick={() => remove(i.key)} aria-label="Remove photo" className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface shadow-card hover:bg-canvas">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
              {i.error && <p role="alert" className="mt-1 max-w-24 text-xs font-medium text-danger">{i.error}</p>}
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => void pick(e.target.files)} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={count >= max} onClick={() => input.current?.click()}>
          <ImagePlus className="h-4 w-4" aria-hidden /> Add photos
        </Button>
        <span className="text-caption">{count}/{max}</span>
      </div>
      {note && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{note}</p>}
    </div>
  );
}
