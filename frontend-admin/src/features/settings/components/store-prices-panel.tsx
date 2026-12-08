"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Field, Input, Notice, toast } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { joinReason, STORE_PRICE_REASONS } from "@/constants/reasons";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { api, errorMessage } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { usePermission } from "@/hooks/use-permission";
import { formatDate } from "@/lib/format";

interface StorePriceRow { countryCode: string; currency: string; monthlyMinor: number; yearlyMinor: number; savedAt: string; savePercent: number | null }

const money = (minor: number, currency: string) => {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 10 ** digits);
};
const toMinor = (v: string, currency: string) => {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return Math.round(Number(v) * 10 ** digits);
};

/** SP 4.2.3: the website shows only the saved store copy, entered here exactly as it appears in the store. */
export function StorePricesPanel() {
  const qc = useQueryClient();
  const canManage = usePermission("settings.manage");
  const query = useQuery({ queryKey: ["store-prices"], queryFn: () => (useMocks ? Promise.resolve([] as StorePriceRow[]) : api.get<StorePriceRow[]>("/admin/store-prices")) });
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [monthly, setMonthly] = useState("");
  const [yearly, setYearly] = useState("");
  const [askSave, setAskSave] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (reason: string) => api.put(`/admin/store-prices/${country.trim().toUpperCase()}`, { currency: currency.trim().toUpperCase(), monthlyMinor: toMinor(monthly, currency.trim().toUpperCase() || "USD"), yearlyMinor: toMinor(yearly, currency.trim().toUpperCase() || "USD"), reason }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["store-prices"] }); toast.success("Saved store copy updated"); setAskSave(false); setCountry(""); setMonthly(""); setYearly(""); },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (v: { code: string; reason: string }) => api.delete(`/admin/store-prices/${v.code}`, { body: { reason: v.reason } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["store-prices"] }); toast.success("Removed"); setRemoving(null); },
    onError: (e) => toast.error("Not removed", errorMessage(e)),
  });
  const valid = /^[A-Za-z]{2}$/.test(country) && /^[A-Za-z]{3}$/.test(currency) && Number(monthly) > 0 && Number(yearly) > 0;
  return (
    <div className="space-y-4">
      <Notice tone="info">
        Saved store copy. Enter each price exactly as the App Store or Google Play shows it for that country. The website shows only these figures; a country with no row shows no price. Every change is logged.
      </Notice>
      {useMocks && <Notice tone="warning" title="Sample data">Demo mode: nothing is saved on a server.</Notice>}
      <QueryBoundary query={query}>
        {(rows) => (
          <Card>
            <table className="w-full text-sm">
              <thead className="text-left text-muted"><tr><th className="p-3">Country</th><th className="p-3">Monthly</th><th className="p-3">Yearly</th><th className="p-3">Save</th><th className="p-3">Saved store copy, last saved</th><th className="p-3" /></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.length === 0 && <tr><td colSpan={6} className="p-4 text-muted">No store prices saved yet. The website shows no price until one is added.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.countryCode}>
                    <td className="p-3 font-medium">{r.countryCode}</td>
                    <td className="p-3">{money(r.monthlyMinor, r.currency)}</td>
                    <td className="p-3">{money(r.yearlyMinor, r.currency)}</td>
                    <td className="p-3">{r.savePercent ? `${r.savePercent}%` : "none"}</td>
                    <td className="p-3">{formatDate(r.savedAt)}</td>
                    <td className="p-3 text-right">{canManage && <Button size="sm" variant="ghost" onClick={() => { setCountry(r.countryCode); setCurrency(r.currency); }} >Edit</Button>}{canManage && <Button size="sm" variant="ghost" onClick={() => setRemoving(r.countryCode)}>Remove</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </QueryBoundary>
      {canManage && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold">Add or replace a country</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Country code" htmlFor="sp-country" hint="Two letters, e.g. PK"><Input id="sp-country" value={country} maxLength={2} onChange={(e) => setCountry(e.target.value)} /></Field>
            <Field label="Currency" htmlFor="sp-cur" hint="Three letters, e.g. USD"><Input id="sp-cur" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value)} /></Field>
            <Field label="Monthly price" htmlFor="sp-m"><Input id="sp-m" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></Field>
            <Field label="Yearly price" htmlFor="sp-y"><Input id="sp-y" inputMode="decimal" value={yearly} onChange={(e) => setYearly(e.target.value)} /></Field>
          </div>
          <Button className="mt-3" disabled={!valid || useMocks} onClick={() => setAskSave(true)}>Save as store copy</Button>
        </Card>
      )}
      <ReasonDialog
        open={askSave}
        onClose={() => setAskSave(false)}
        onConfirm={(v) => save.mutate(joinReason(v.reason, v.note))}
        pending={save.isPending}
        reasons={STORE_PRICE_REASONS.save}
        title={`Save the store copy for ${country.trim().toUpperCase()}?`}
        description="The website shows this price from now on. Logged."
        confirmLabel="Save"
      />
      <ReasonDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={(v) => removing && remove.mutate({ code: removing, reason: joinReason(v.reason, v.note) })}
        pending={remove.isPending}
        reasons={STORE_PRICE_REASONS.remove}
        tone="danger"
        title={`Remove the saved price for ${removing ?? ""}?`}
        description="The website shows no price for this country afterwards. Logged."
        confirmLabel="Remove"
      />
    </div>
  );
}
