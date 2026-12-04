"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { AlertTriangle } from "lucide-react";
import { Button, Card, CardBody, Checkbox, Field, Input, Notice, Radio, Select, Textarea, toast } from "@/components/ui";
import { useCategories } from "@/hooks/use-categories";
import { geoService } from "@/services/geo.service";
import { userService } from "@/services/user.service";
import { usePlaceStore } from "@/stores/place.store";
import { LIMITS } from "@/constants/limits";
import { errorMessage } from "@/lib/api-client";
import { usePostGuard } from "@/features/account/use-post-guard";
import { POLICY } from "@/constants/policy";
import { RequestPhotos } from "./request-photos";

const L = LIMITS.request;
// RQ 8.1: any URL fails the free check.
const noLinks = (v: string) => !/(https?:\/\/|www\.)\S+/i.test(v);

const schema = z
  .object({
    categories: z.array(z.string()).min(1, "Select 1 to 3 categories.").max(L.categories, "You can choose up to 3 categories."),
    title: z.string().trim().min(L.title.min, "Please give your request a short title — at least 5 characters.").max(L.title.max).refine(noLinks, "Requests can't contain links."),
    description: z.string().trim().min(L.description.min, "Please add a little more detail — at least 20 characters.").max(L.description.max).refine(noLinks, "Requests can't contain links."),
    budget: z.string().max(L.budget).optional(),
    whereKind: z.enum(["CITIES", "COUNTRY", "WORLDWIDE"]),
    cities: z.array(z.string()).max(L.cities, "You can choose up to 3 cities."),
    radiusKm: z.number().min(1).max(50),
  })
  .refine((v) => v.whereKind !== "CITIES" || v.cities.length > 0, { path: ["cities"], message: "Tell us where you need it." });
type Values = z.infer<typeof schema>;

/** `editId`: edit that open request instead of posting a new one. */
export function RequestForm({ editId }: { editId?: string } = {}) {
  const router = useRouter();
  const from = useSearchParams().get("from");
  const [countryCode, setCountryCode] = useState(usePlaceStore.getState().place.countryCode);
  const categories = useCategories();
  const places = useQuery({ queryKey: ["geo", "places", countryCode], queryFn: () => geoService.places(countryCode), enabled: !!countryCode });
  const countries = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const countryName = countries.data?.find((c) => c.code === countryCode)?.name ?? countryCode;

  const { register, handleSubmit, watch, setValue, reset, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { categories: [], title: "", description: "", budget: "", whereKind: "CITIES", cities: [], radiusKm: 10 },
  });
  // RQ 5.2 Repost (?from=) starts a NEW request pre-filled from an old one; Edit (editId) changes the open request itself.
  const sourceId = editId ?? from;
  useEffect(() => {
    if (!sourceId || !categories.data) return;
    userService.request(sourceId).then((r) => {
      if (!r) return;
      if (r.countryCode) setCountryCode(r.countryCode);
      if (editId) setPhotos(r.photos);
      reset({ categories: r.categories.map((n) => categories.data?.find((c) => c.name === n)?.id).filter((x): x is string => !!x), title: r.title, description: r.description, budget: r.budget ?? "", whereKind: r.where.kind, cities: r.where.kind === "CITIES" ? r.where.cities : [], radiusKm: r.where.kind === "CITIES" ? r.where.radiusKm ?? 10 : 10 });
    });
  }, [sourceId, editId, reset, categories.data]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const { guard } = usePostGuard();
  const post = useMutation({
    mutationFn: (v: Values) =>
      (editId ? (a: Parameters<typeof userService.createRequest>[0], b: Parameters<typeof userService.createRequest>[1]) => userService.updateRequest(editId, a, b) : userService.createRequest)({
        title: v.title,
        description: v.description,
        // Display names are looked up from the ids so the request always shows the same names as the category list.
        categories: v.categories.map((id) => categories.data?.find((c) => c.id === id)?.name).filter((x): x is string => !!x),
        budget: v.budget || undefined,
        where: v.whereKind === "CITIES" ? { kind: "CITIES", cities: v.cities, radiusKm: v.cities.length === 1 ? v.radiusKm : undefined } : v.whereKind === "COUNTRY" ? { kind: "COUNTRY", country: countryName } : { kind: "WORLDWIDE" },
      }, {
        // Every chosen category and city goes to the API; businesses in any of them (and their sub-categories) are matched.
        categoryIds: v.categories,
        cityIds: v.whereKind === "CITIES" ? v.cities.map((n) => places.data?.cities.find((c) => c.name === n)?.id).filter((x): x is string => !!x) : undefined,
        countryCode: v.whereKind !== "WORLDWIDE" && countryCode ? countryCode : undefined,
        scope: v.whereKind === "CITIES" ? "LOCAL" : v.whereKind === "COUNTRY" ? "NATIONAL" : "INTERNATIONAL",
        radiusKm: v.whereKind === "CITIES" ? v.radiusKm : undefined,
        photos: photos.length ? photos : undefined,
      }),
    onSuccess: (r) => {
      const n = r.matchedCount ?? 0;
      if (editId) {
        toast.success("Your request was updated.", n > 0 ? `It is visible to ${n} matching ${n === 1 ? "business" : "businesses"}.` : undefined);
        router.push("/account/requests");
        return;
      }
      toast.success(n > 0 ? `Your request is live. We sent it to ${n} matching ${n === 1 ? "business" : "businesses"}.` : "Your request is live. No matching business yet; it stays open for 7 days.");
      router.push("/account/requests");
    },
  });

  const v = watch();
  const e = formState.errors;
  const toggle = (k: "categories" | "cities", value: string, max: number) => {
    const cur = v[k];
    setValue(k, cur.includes(value) ? cur.filter((x) => x !== value) : cur.length < max ? [...cur, value] : cur, { shouldValidate: formState.isSubmitted });
  };

  return (
    <form noValidate onSubmit={handleSubmit((x) => guard(() => post.mutate(x)))} className="space-y-6">
      {editId && <Notice tone="info">Editing your open request. Businesses it already reached keep it and see it marked Edited; new matches are told once. This does not count as a new post today.</Notice>}
      {post.isError && <Notice tone="danger">{errorMessage(post.error)}</Notice>}
      <Card>
        <CardBody className="space-y-5">
          <fieldset>
            <legend className="text-label">Category <span className="text-brand-600">*</span> <span className="font-normal text-muted">(up to {L.categories})</span></legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.data?.map((c) => {
                const on = v.categories.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle("categories", c.id, L.categories)} className={on ? "rounded-full border border-brand-500 bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700" : "rounded-full border border-line px-3 py-1 text-sm hover:border-slate-300"}>
                    {c.path.join(" › ")}
                  </button>
                );
              })}
            </div>
            {e.categories && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{e.categories.message}</p>}
          </fieldset>
          <Field label="Title" htmlFor="rq-title" required error={e.title?.message} count={{ value: v.title.length, max: L.title.max }}>
            <Input id="rq-title" maxLength={L.title.max} placeholder="What do you need? e.g. AC repair for split unit" {...register("title")} />
          </Field>
          <Field label="Description" htmlFor="rq-desc" required error={e.description?.message} count={{ value: v.description.length, max: L.description.max }}>
            <Textarea id="rq-desc" rows={5} placeholder="Describe your need — what, when, and any important details" maxLength={L.description.max} {...register("description")} />
          </Field>
          <Field label="Budget" htmlFor="rq-budget" count={{ value: v.budget?.length ?? 0, max: L.budget }}>
            <Input id="rq-budget" maxLength={L.budget} placeholder="e.g. 50–80 USD" {...register("budget")} />
          </Field>
          <RequestPhotos value={photos} onChange={setPhotos} onBusyChange={setUploading} />
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          <p className="text-label">Where do you need it? <span className="text-brand-600">*</span></p>
          <Field label="Country" htmlFor="rq-country" className="max-w-xs">
            <Select id="rq-country" value={countryCode} onChange={(e) => { setCountryCode(e.target.value); setValue("cities", []); }}>
              <option value="">Choose a country</option>
              {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </Select>
          </Field>
          <div className="flex flex-wrap gap-5">
            <Radio label="Cities" value="CITIES" {...register("whereKind")} />
            {countryCode && <Radio label={`Anywhere in ${countryName}`} value="COUNTRY" {...register("whereKind")} />}
            <Radio label="Worldwide" value="WORLDWIDE" {...register("whereKind")} />
          </div>
          {v.whereKind === "CITIES" && (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                {places.data?.cities.map((c) => (
                  <Checkbox key={c.id} id={`city-${c.id}`} label={c.name} checked={v.cities.includes(c.name)} disabled={!v.cities.includes(c.name) && v.cities.length >= L.cities} onChange={() => toggle("cities", c.name, L.cities)} />
                ))}
              </div>
              {e.cities && <p role="alert" className="text-xs font-medium text-danger">{e.cities.message}</p>}
              {v.cities.length === 1 && (
                <Field label="Radius" htmlFor="rq-radius" className="max-w-48">
                  <Select id="rq-radius" {...register("radiusKm", { valueAsNumber: true })}>
                    {[1, 5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
                  </Select>
                </Field>
              )}
            </>
          )}
        </CardBody>
      </Card>

      {/* RQ 4.1.3.1: always shown, never dismissable. */}
      <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />For a real emergency, call your local emergency services now. NAAMPATA requests are not an emergency service.</p>
      <div className="flex flex-col items-end gap-2">
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" loading={post.isPending} disabled={uploading}>{uploading ? "Uploading photos…" : editId ? "Save changes" : "Post Request"}</Button>
        </div>
        <p className="text-meta">Your request is sent only to businesses that match it.</p>
        {/* L14: the Request's life is no longer printed in the Terms, so the form shows its end time. TODO(spec): REQUEST_LIFE_DAYS value. */}
        <p className="text-meta">It stays Live until {new Date(Date.now() + POLICY.REQUEST_LIFE_DAYS * 86400000).toLocaleDateString()}, then it ends.</p>
      </div>
    </form>
  );
}
