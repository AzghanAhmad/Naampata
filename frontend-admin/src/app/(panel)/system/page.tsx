"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DatabaseBackup, Eraser, Gauge, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Modal, Notice, Radio, Select, Textarea, toast } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { joinReason, MAP_KEY_REASONS, RATE_OVERRIDE_REASONS } from "@/constants/reasons";
import { cacheAvailable, systemService } from "@/services/system.service";
import { useMocks } from "@/config/env";
import { BUSINESS_CATEGORIES, CITIES } from "@/constants/geo";
import { OVERRIDABLE_LIMITS } from "@/constants/system";
import { errorMessage } from "@/lib/api-client";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { MapKey } from "@/types/system";

function useSystemMutation<V, R>(fn: (v: V) => Promise<R>, key: string, success: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["system", key] });
      toast.success(success, "Logged in the audit log.");
      onDone?.();
    },
    onError: (e) => toast.error("Refused", errorMessage(e)),
  });
}

/** S 11.4: start a search index rebuild. Rebuilding never changes any ranking (S 11.3.1). */
function IndexCard() {
  const [confirm, setConfirm] = useState(false);
  const status = useQuery({ queryKey: ["system", "index"], queryFn: systemService.indexStatus, refetchInterval: 3_000 });
  const rebuild = useSystemMutation(() => systemService.rebuildIndex(), "index", "Rebuild started", () => setConfirm(false));
  const s = status.data;
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><DatabaseBackup className="h-4 w-4" aria-hidden /> Search index</span>} action={s && <Badge tone={s.state === "Rebuilding" ? "warning" : "success"} dot>{s.state}</Badge>} />
      <CardBody className="space-y-3 text-sm">
        {s?.rebuildAvailable !== false && <p>Last rebuild {formatDateTime(s?.lastRebuildAt)}{s?.lastRebuildBy ? ` by ${s.lastRebuildBy}` : ""}.</p>}
        <p>{s ? (s.rebuildAvailable === false ? `Search engine: ${s.provider ?? "database"}.` : `${formatNumber(s.mismatches)} rows differ between the index and the database.`) : "…"}</p>
        {s?.rebuildAvailable === false && <p className="rounded-lg bg-canvas px-3 py-2 text-caption">{s.note ?? "A rebuild is not available."}</p>}
        <Button variant="outline" onClick={() => setConfirm(true)} disabled={!s || s.state === "Rebuilding" || s.rebuildAvailable === false}>Start a rebuild</Button>
      </CardBody>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => rebuild.mutate(undefined)} loading={rebuild.isPending} title="Start a search index rebuild?" description="Search keeps working while the index rebuilds. Logged." confirmLabel="Start rebuild" />
    </Card>
  );
}

/** S 11.1.1: clear the search cache for ONE city or ONE category. */
function CacheCard() {
  const [scope, setScope] = useState<"city" | "category">("city");
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState(false);
  const history = useQuery({ queryKey: ["system", "cache"], queryFn: systemService.cacheClears });
  const clear = useSystemMutation(() => systemService.clearCache(scope, value), "cache", "Cache cleared", () => setConfirm(false));
  const options: readonly string[] = scope === "city" ? CITIES.map((c) => c.city) : BUSINESS_CATEGORIES;
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><Eraser className="h-4 w-4" aria-hidden /> Search cache</span>} description="One city or one category at a time." />
      <CardBody className="space-y-3">
        <div className="flex gap-4">
          <Radio name="cache-scope" label="One city" checked={scope === "city"} onChange={() => { setScope("city"); setValue(""); }} />
          <Radio name="cache-scope" label="One category" checked={scope === "category"} onChange={() => { setScope("category"); setValue(""); }} />
        </div>
        <label className="block">
          <span className="sr-only">{scope === "city" ? "City" : "Category"}</span>
          <Select value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">Choose a {scope}…</option>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        </label>
        {!cacheAvailable && <p className="rounded-lg bg-canvas px-3 py-2 text-caption">Search results are not cached yet, so there is nothing to clear. This switches on when a search cache is added.</p>}
        <Button variant="outline" disabled={!value || !cacheAvailable} onClick={() => setConfirm(true)}>Clear cache</Button>
        <ul className="space-y-1 text-caption">
          {history.data?.slice(0, 5).map((c) => <li key={c.id}>{c.scope === "city" ? "City" : "Category"} {c.value} · {c.by} · {formatDateTime(c.at)}</li>)}
        </ul>
      </CardBody>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => clear.mutate(undefined)} loading={clear.isPending} title={`Clear the search cache for ${value}?`} description="Results for this one city or category are rebuilt on the next search. Logged." confirmLabel="Clear cache" />
    </Card>
  );
}

/** S 11.1.1: override a rate limit for ONE account, with a reason, logged. */
function RateOverrideCard() {
  const [form, setForm] = useState({ accountId: "", limit: OVERRIDABLE_LIMITS[0] as string, value: "", reason: "" });
  const [ending, setEnding] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["system", "overrides"], queryFn: systemService.rateOverrides });
  const add = useSystemMutation(() => systemService.addRateOverride(form), "overrides", "Override saved", () => setForm((f) => ({ ...f, accountId: "", value: "", reason: "" })));
  const end = useSystemMutation((v: { id: string; reason: string }) => systemService.removeRateOverride(v.id, v.reason), "overrides", "Override ended", () => setEnding(null));
  const valueOk = /^\d+$/.test(form.value.trim()) && Number(form.value) > 0;
  const valid = form.accountId.trim() && valueOk && form.reason.trim().length >= 3;
  return (
    <Card className="lg:col-span-2">
      <CardHeader title={<span className="flex items-center gap-2"><Gauge className="h-4 w-4" aria-hidden /> Rate-limit overrides</span>} description="One account at a time. The young-account rule and per-IP alerts are unchanged." />
      <CardBody className="space-y-4">
        {/* TODO(spec): S 11.1.1 is not in the AP pack; whether an override expires by itself is not stated, so overrides last until ended here. */}
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); if (valid) add.mutate(undefined); }} noValidate>
          <Field label="Account ID" htmlFor="ro-account" required><Input id="ro-account" placeholder={useMocks ? "acc-1001" : "Account ID (UUID)"} value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} /></Field>
          <Field label="Limit" htmlFor="ro-limit" required>
            <Select id="ro-limit" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })}>
              {OVERRIDABLE_LIMITS.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label="New value for this account" htmlFor="ro-value" required error={form.value && !valueOk ? "Enter a whole number above 0" : undefined}><Input id="ro-value" inputMode="numeric" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
          <Field label="Reason" htmlFor="ro-reason" required count={{ value: form.reason.length, max: 500 }}><Textarea id="ro-reason" rows={1} maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><Button type="submit" variant="navy" disabled={!valid} loading={add.isPending}>Save override</Button></div>
        </form>
        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
          {list.data?.length === 0 && <li className="px-3 py-3 text-meta">No overrides in force.</li>}
          {list.data?.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span><span className="font-mono">{r.accountId}</span> · {r.limit} = <strong>{r.value}</strong> <span className="text-caption">· {r.reason} · {r.by}, {formatDateTime(r.at)}</span></span>
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => setEnding(r.id)}>End override</Button>
            </li>
          ))}
        </ul>
      </CardBody>
      <ReasonDialog open={Boolean(ending)} onClose={() => setEnding(null)} onConfirm={(v) => ending && end.mutate({ id: ending, reason: joinReason(v.reason, v.note) })} pending={end.isPending} reasons={RATE_OVERRIDE_REASONS.end} tone="danger" title="End this override?" description="The account returns to the normal limit. Logged." confirmLabel="End override" />
    </Card>
  );
}

/** ML 11.6: map keys and their restrictions. Key values are never shown in full. */
function MapKeysCard() {
  const keys = useQuery({ queryKey: ["system", "map-keys"], queryFn: systemService.mapKeys });
  const [editing, setEditing] = useState<MapKey | null>(null);
  const [text, setText] = useState("");
  const save = useSystemMutation((v: { id: string; restrictions: string; reason: string }) => systemService.updateMapKeyRestrictions(v.id, v.restrictions, v.reason), "map-keys", "Restrictions saved", () => setEditing(null));
  return (
    <Card className="lg:col-span-2">
      <CardHeader title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4" aria-hidden /> Map keys</span>} description="Restrictions limit where each key works. Key values live on the server only." />
      {/* TODO(spec): ML 11.4/11.6 are not in the AP pack; replacing a key value is left to the server-side secret store. */}
      <ul className="divide-y divide-line">
        {keys.data?.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <div>
              <p className="font-medium">{k.label} <span className="font-mono text-xs text-muted">{k.maskedKey}</span></p>
              <p className="text-caption">{k.restrictions} · {k.updatedBy}, {formatDateTime(k.updatedAt)}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => { setText(k.restrictions); setEditing(k); }}>Edit restrictions</Button>
          </li>
        ))}
      </ul>
      {editing && (
        <ReasonDialog
          open
          onClose={() => setEditing(null)}
          title={`Restrictions: ${editing.label}`}
          reasons={MAP_KEY_REASONS}
          confirmLabel="Save"
          pending={save.isPending}
          confirmDisabled={!text.trim() || text.trim() === editing.restrictions}
          onConfirm={(v) => save.mutate({ id: editing.id, restrictions: text.trim(), reason: joinReason(v.reason, v.note) })}
        >
          <Field label="Allowed referrers, app IDs or bundles" htmlFor="mk-restrictions"><Textarea id="mk-restrictions" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </ReasonDialog>
      )}
    </Card>
  );
}

/** S 11.2: read-only search screens. The mismatch count is the most important number (S 11.2.1). */
function SearchHealthCard() {
  const q = useQuery({ queryKey: ["system", "search-health"], queryFn: systemService.searchHealth });
  const h = q.data;
  if (!h) return null;
  const gap = h.searchableInDatabase - h.indexed;
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Search health" description="Read-only. Heavy cross-reports run nightly (Rulebook 9.7.5)." action={<Badge tone={gap === 0 ? "success" : "danger"} dot>{gap === 0 ? "Index matches database" : `${formatNumber(gap)} searchable listings missing from the index`}</Badge>} />
      <CardBody className="space-y-3 text-sm">
        <p>Indexed {formatNumber(h.indexed)} vs searchable in the database {formatNumber(h.searchableInDatabase)}. A rebuild switches only after the count, a sample compare, no hidden-listing-visible and every-field checks pass; the old index is kept 24 hours (S 11.4.1).</p>
        <p>{h.requestsPerMinute} requests/min (last hour) · median {h.medianAnswerMs != null ? `${h.medianAnswerMs} ms` : "not recorded"} · p95 {h.p95AnswerMs != null ? `${h.p95AnswerMs} ms` : "not recorded"} · failures in 24 h {h.failures24h ?? "not recorded"} · index lag {h.indexLagSeconds != null ? `${h.indexLagSeconds} s` : "not applicable"}</p>
        {h.cache && <p>Cache hit rate {h.cache.hitRatePercent}% · {h.cache.clearsFired} clears fired · {h.cache.warmJobsDone} warm jobs done</p>}
        <div>
          <p className="text-label">Rate-limit hits</p>
          <ul>{h.rateLimitHits.map((r) => <li key={r.who} className="text-caption">{r.kind} {r.who}: {r.hits} hits on {r.limit}</li>)}</ul>
        </div>
        <div>
          <p className="text-label">Flagged-account searches (30 days, flagged accounts only, S 11.2.2)</p>
          <ul>{h.flaggedAccountSearches.map((r) => <li key={r.accountId} className="text-caption">{r.accountId}: {r.searches30d} searches, flagged for {r.flaggedFor}</li>)}</ul>
        </div>
        <div>
          <p className="text-label">Category gaps (no matching category anywhere)</p>
          <ul>{h.categoryGaps.map((r) => <li key={r.words} className="text-caption">{r.words}: {r.searches}</li>)}</ul>
        </div>
        <p className="rounded-lg bg-canvas px-3 py-2 text-caption">There is no ranking override of any kind: no moving, pinning, featuring, boosting or per-listing ranking value, and no hand removal from the index (S 11.3, Rulebook 5.9.4).</p>
      </CardBody>
    </Card>
  );
}

/** AP 11.2 / AP 6.2: the Super Admin search and map controls. Each card shows only to its key holders. */
export default function SystemPage() {
  return (
    <RequirePermission permission="settings.manage">
      <PageHeader title="Search & maps" description="Super Admin controls. Nothing here moves anything up in search. Every action is logged." />
      {useMocks ? (
        <Notice tone="warning" title="Sample data" className="mb-5">Demo mode: nothing here changes a real system.</Notice>
      ) : (
        <Notice tone="info" className="mb-5">Rate-limit overrides and map-key restrictions are recorded and logged. An override is stored against the account and applies as each limit is connected to it. Map key values stay in the server environment.</Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <IndexCard />
        <CacheCard />
        <RateOverrideCard />
        <MapKeysCard />
        <SearchHealthCard />
      </div>
    </RequirePermission>
  );
}
