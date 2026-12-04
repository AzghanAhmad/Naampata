"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, FolderPlus, ImagePlus, Trash2 } from "lucide-react";
import { Button, ButtonLink, Field, Input, Select } from "@/components/ui";
import { LIMITS, LISTING_EXTRA_LIMITS } from "@/constants/limits";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/api-client";
import { businessService, type OwnerListing } from "@/services/business.service";
import type { ListingPhoto } from "@/types/listing";
import { albumNameError } from "../schemas/listing.schema";

type Patch = Pick<OwnerListing, "logoUrl" | "coverUrl" | "photos" | "albums">;

function Picker({ label, onFiles, multiple, disabled }: { label: string; onFiles: (f: File[]) => void; multiple?: boolean; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept={LISTING_EXTRA_LIMITS.photoAcceptTypes.join(",")} multiple={multiple} hidden onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => ref.current?.click()}><ImagePlus className="h-4 w-4" />{label}</Button>
    </>
  );
}

/** Rulebook 7.3 minimum input resolution, checked before upload so the owner hears at once. */
async function tooSmall(file: File) {
  try {
    const bmp = await createImageBitmap(file);
    const small = bmp.width < LISTING_EXTRA_LIMITS.photoMinPx || bmp.height < LISTING_EXTRA_LIMITS.photoMinPx;
    bmp.close();
    return small;
  } catch {
    // Formats the browser cannot decode (e.g. HEIC) are checked by the server instead.
    return false;
  }
}

/**
 * BL Step 12: logo, cover and gallery (Free 3, Paid 200, up to 20 per batch), plus named albums on Paid.
 * Every message is from BL 4.21.3 Step 12. Nothing is deleted when the plan drops: extras are hidden (BL 4.11.11).
 */
export function PhotosForm({ defaults, onSave, busy, isPaid }: { defaults: Patch; onSave: (p: Patch) => void; busy?: boolean; isPaid?: boolean }) {
  const [state, setState] = useState<Patch>({ ...defaults, albums: defaults.albums ?? [] });
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [albumName, setAlbumName] = useState("");
  const [albumError, setAlbumError] = useState<string | null>(null);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [atAlbumLimit, setAtAlbumLimit] = useState(false);
  const max = isPaid ? LIMITS.listing.photos.PAID : LIMITS.listing.photos.FREE;
  const albums = state.albums ?? [];

  useEffect(() => {
    if (!isPaid) return;
    let live = true;
    businessService.albumLimitReached(albums.length).then((r) => live && setAtAlbumLimit(r));
    return () => { live = false; };
  }, [albums.length, isPaid]);

  async function upload(files: File[]): Promise<string[]> {
    setUploading(true);
    const errs: string[] = [];
    const urls: string[] = [];
    try {
      for (const f of files) {
        if (await tooSmall(f)) { errs.push("This photo is too small. Please choose a sharper one."); continue; }
        try {
          urls.push((await businessService.uploadPhoto(f)).url);
        } catch (e) {
          errs.push(errorMessage(e, "The photo didn't upload. Please try again."));
        }
      }
    } finally {
      setUploading(false);
      setErrors([...new Set(errs)]);
    }
    return urls;
  }

  async function addGallery(files: File[]) {
    if (files.length > LISTING_EXTRA_LIMITS.photoBatch) return setErrors(["You can upload up to 20 photos at a time."]);
    const room = max - state.photos.length;
    if (files.length > room) {
      return setErrors([isPaid ? "Paid listings can have up to 200 photos." : "Free listings can have up to 3 photos. Switch to Paid for up to 200."]);
    }
    const urls = await upload(files);
    const added: ListingPhoto[] = urls.map((url, i) => ({ id: `new-${Date.now()}-${i}`, url, alt: "" }));
    setState((s) => ({ ...s, photos: [...s.photos, ...added] }));
  }
  const single = (key: "logoUrl" | "coverUrl") => async (files: File[]) => {
    const [url] = await upload(files.slice(0, 1));
    if (url) setState((s) => ({ ...s, [key]: url }));
  };
  const move = (i: number, to: number) =>
    setState((s) => {
      const photos = [...s.photos];
      const [p] = photos.splice(i, 1);
      photos.splice(to, 0, p);
      return { ...s, photos };
    });
  const moveAlbum = (i: number, to: number) =>
    setState((s) => {
      const list = [...(s.albums ?? [])];
      const [a] = list.splice(i, 1);
      list.splice(to, 0, a);
      return { ...s, albums: list };
    });

  function createAlbum() {
    const err = albumNameError(albumName, albums);
    if (err) return setAlbumError(err);
    setState((s) => ({ ...s, albums: [...(s.albums ?? []), albumName.trim()] }));
    setAlbumName("");
    setAlbumError(null);
    setAlbumOpen(false);
  }
  /** BL 4.11.10: deleting an album never deletes its photos; they return to the main gallery. */
  const deleteAlbum = (name: string) =>
    setState((s) => ({ ...s, albums: (s.albums ?? []).filter((a) => a !== name), photos: s.photos.map((p) => (p.album === name ? { ...p, album: undefined } : p)) }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {([["logoUrl", "Logo", "Recommended 400 × 400 px", "aspect-square w-28"], ["coverUrl", "Cover image", "Recommended 1200 × 400 px", "aspect-[3/1] w-full"]] as const).map(([k, label, hint, cls]) => (
          <div key={k} className="space-y-2">
            <p className="text-label">{label}</p>
            <div className={`${cls} overflow-hidden rounded-xl border border-dashed border-line bg-canvas`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {state[k] && <img src={state[k]} alt="" className="h-full w-full object-cover" />}
            </div>
            <p className="text-caption">{hint}</p>
            <div className="flex gap-2">
              <Picker label={state[k] ? "Replace" : "Upload"} onFiles={single(k)} disabled={uploading} />
              {state[k] && <Button variant="ghost" size="sm" onClick={() => setState((s) => ({ ...s, [k]: undefined }))}>Remove</Button>}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-label">Gallery photos <span className="text-caption">({Math.min(state.photos.length, max)} of {max} photos)</span></p>
          <Picker label="Add photos" multiple onFiles={addGallery} disabled={uploading} />
        </div>
        {!isPaid && <p className="text-caption">Free listings can have up to {max} photos. <Link href="/account/business/plan" className="text-brand-700 underline">Switch to Paid</Link> for up to {LIMITS.listing.photos.PAID}.</p>}
        <p className="text-caption">Up to 20 per upload. The first gallery photo is your search card picture.</p>
        {errors.length > 0 && (
          <ul role="alert" className="space-y-0.5">
            {errors.map((e) => <li key={e} className="text-xs font-medium text-danger">{e}</li>)}
          </ul>
        )}
        {!isPaid && state.photos.length > max && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Photos beyond the first 3 are hidden, not deleted. Move the ones you want into the first 3 places.</p>
        )}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {state.photos.map((p, i) => {
            const hidden = i >= max;
            return (
              <li key={p.id} className={cn("space-y-1.5 rounded-xl border p-1.5", hidden ? "border-dashed border-line opacity-60" : "border-line")}>
                <div className="relative aspect-square overflow-hidden rounded-lg bg-canvas">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.alt || `Gallery photo ${i + 1}`} className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute top-1 left-1 rounded-md bg-navy-900/80 px-1.5 py-0.5 text-[11px] font-medium text-white">Card picture</span>}
                  {hidden && <span className="absolute inset-x-0 bottom-0 bg-white/90 py-0.5 text-center text-[11px] font-medium">Hidden on Free</span>}
                </div>
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="icon" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Move photo ${i + 1} later`} disabled={i === state.photos.length - 1} onClick={() => move(i, i + 1)}><ArrowRight className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} className="text-danger" onClick={() => setState((s) => ({ ...s, photos: s.photos.filter((x) => x.id !== p.id) }))}><Trash2 className="h-4 w-4" /></Button>
                </div>
                {isPaid && albums.length > 0 && (
                  <Select aria-label={`Album for photo ${i + 1}`} className="h-8 text-xs" value={p.album ?? ""} onChange={(e) => setState((s) => ({ ...s, photos: s.photos.map((x) => (x.id === p.id ? { ...x, album: e.target.value || undefined } : x)) }))}>
                    <option value="">No album</option>
                    {albums.map((a) => <option key={a} value={a}>{a}</option>)}
                  </Select>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-label">Albums</p>
          <Button
            variant="outline"
            size="sm"
            disabled={isPaid && atAlbumLimit}
            onClick={() => (isPaid ? setAlbumOpen(true) : setAlbumError("Albums are part of the Paid plan. Upgrade to make albums."))}
          >
            <FolderPlus className="h-4 w-4" />New album
          </Button>
        </div>
        {isPaid && atAlbumLimit && <p className="text-caption">You have reached the album limit.</p>}
        {!isPaid && albumError && (
          <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-muted">{albumError}<ButtonLink href="/account/business/plan" variant="ghost" size="sm" className="text-brand-700">See plans</ButtonLink></p>
        )}
        {!isPaid && albums.length > 0 && <p className="text-caption">Your albums are hidden on the Free plan, not deleted. They return with the Paid plan.</p>}
        {isPaid && albumOpen && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Album name" htmlFor="album-name" className="min-w-56 flex-1" error={albumError ?? undefined} count={{ value: albumName.length, max: 40 }}>
              <Input id="album-name" dir="auto" maxLength={40} value={albumName} invalid={!!albumError} onChange={(e) => { setAlbumName(e.target.value); setAlbumError(null); }} />
            </Field>
            <Button size="sm" onClick={createAlbum}>Create</Button>
            <Button size="sm" variant="ghost" onClick={() => { setAlbumOpen(false); setAlbumError(null); }}>Cancel</Button>
          </div>
        )}
        {albums.length > 0 && (
          <ol className={cn("divide-y divide-line rounded-lg border border-line", !isPaid && "opacity-50")}>
            {albums.map((a, i) => (
              <li key={a} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span dir="auto">{a} <span className="text-caption">· {state.photos.filter((p) => p.album === a).length} photos</span></span>
                {isPaid && (
                  <span className="flex gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Move album ${a} up`} disabled={i === 0} onClick={() => moveAlbum(i, i - 1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Move album ${a} down`} disabled={i === albums.length - 1} onClick={() => moveAlbum(i, i + 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete album ${a}`} onClick={() => deleteAlbum(a)}><Trash2 className="h-4 w-4" /></Button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        {isPaid && albums.length > 0 && <p className="text-caption">Deleting an album keeps its photos; they go back to the main gallery.</p>}
      </div>
      <div className="flex justify-end border-t border-line pt-4"><Button loading={busy || uploading} onClick={() => onSave(state)}>Save photos</Button></div>
    </div>
  );
}
