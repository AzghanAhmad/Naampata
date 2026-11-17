"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { Button, Field, Input, Modal, Notice } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import type { PlatformSetting } from "@/types/setting";
import { useUpdateSetting } from "../hooks/use-settings";

type Step = "edit" | "confirm" | "second";

/** Rulebook 1.4.6: changes touching more than 100 live items need a second confirmation. */
const SECOND_CONFIRM_OVER = 100;

/** AP 3.4: current → new → affected count → confirm → (second confirm) → new version n+1. */
export function EditSettingDialog({ setting, onClose }: { setting: PlatformSetting; onClose: () => void }) {
  const [value, setValue] = useState(setting.value);
  const [step, setStep] = useState<Step>("edit");
  const update = useUpdateSetting(onClose);

  const numeric = /^-?\d+(\.\d+)?$/.test(setting.value) || setting.key === "AFFILIATE_TAX_PERCENT";
  const invalid = value.trim() === "" ? "Enter a value" : numeric && !/^-?\d+(\.\d+)?$/.test(value.trim()) ? "Enter a number" : undefined;
  const unchanged = value.trim() === setting.value;
  const large = setting.affectedLiveItems > SECOND_CONFIRM_OVER;
  const save = () => update.mutate({ key: setting.key, value: value.trim(), confirmedLarge: large });

  return (
    <Modal
      open
      onClose={update.isPending ? () => undefined : onClose}
      title={`Change ${setting.key}`}
      description={setting.description}
      footer={
        step === "edit" ? (
          <>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button variant="navy" disabled={Boolean(invalid) || unchanged} onClick={() => setStep("confirm")}>Review change</Button>
          </>
        ) : step === "confirm" ? (
          <>
            <Button variant="outline" onClick={() => setStep("edit")}>Back</Button>
            <Button variant="navy" onClick={() => (large ? setStep("second") : save())} loading={!large && update.isPending}>
              {large ? "Continue" : `Save as version ${setting.version + 1}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => setStep("confirm")}>Back</Button>
            <Button variant="danger" onClick={save} loading={update.isPending}>Yes, change {formatNumber(setting.affectedLiveItems)} live items</Button>
          </>
        )
      }
    >
      {step === "edit" && (
        <div className="space-y-4">
          <Field label="Current value">
            <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-sm">{setting.value === "" ? "Not set" : `${setting.value} ${setting.unit}`}</p>
          </Field>
          <Field label={`New value (${setting.unit})`} htmlFor="setting-value" error={invalid} required>
            <Input id="setting-value" value={value} onChange={(e) => setValue(e.target.value)} inputMode={numeric ? "decimal" : "text"} invalid={Boolean(invalid)} />
          </Field>
          <p className="text-caption">Applies to new evaluations only (Rulebook 1.4.4). Every save creates a new numbered version.</p>
        </div>
      )}
      {step !== "edit" && (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-4 rounded-xl bg-canvas p-4 text-center">
            <div><p className="text-caption">Old</p><p className="text-lg font-semibold">{setting.value || "Not set"}</p></div>
            <ArrowRight className="h-5 w-5 text-muted" aria-hidden />
            <div><p className="text-caption">New</p><p className="text-lg font-semibold text-brand-700">{value.trim()}</p></div>
          </div>
          <p className="text-sm">
            <strong className="tabular-nums">{formatNumber(setting.affectedLiveItems)}</strong> live items are affected.
          </p>
          {setting.key === "AFFILIATE_ENABLED" && value.trim() === "Off" && <Notice tone="danger" title="This ends the programme">Join and Share stop, existing links show the landing page without a cookie, and every Signed-up referral becomes Not paid (Programme ended). Earned money is still paid. Switching On again revives nothing.</Notice>}
          {setting.key === "AFFILIATE_TAX_PERCENT" && <Notice tone="warning">Tax is taken at payment time: the new rate applies to every payout marked Paid from today, whenever the money was earned.</Notice>}
          {setting.money && <Notice tone="warning">This is a money value. Every Super Admin is emailed when it changes (AP 10.1).</Notice>}
          {step === "second" && (
            <Notice tone="danger" title="Second confirmation required">
              <span className="inline-flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />This change affects more than 100 live items (Rulebook 1.4.6).</span>
            </Notice>
          )}
        </div>
      )}
    </Modal>
  );
}
