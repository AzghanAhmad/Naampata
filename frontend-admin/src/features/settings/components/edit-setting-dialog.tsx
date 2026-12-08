"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { Button, Field, Input, Modal, Notice, Select } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { parseSettingValue } from "@/services/settings.service";
import type { PlatformSetting, SettingPreview } from "@/types/setting";
import { usePreviewSetting, useUpdateSetting } from "../hooks/use-settings";

type Step = "edit" | "confirm" | "second";

/** Rulebook 1.4.6: changes touching more than 100 live items need a second confirmation. */
const SECOND_CONFIRM_OVER = 100;

/**
 * AP 3.4: current -> new -> what the API says it affects -> confirm -> (second confirm) -> new version n+1.
 * "Review change" asks the API for a preview, so a value that is not a whole number or is out of range is refused
 * here with the API's own message, before anything is saved.
 */
export function EditSettingDialog({ setting, onClose }: { setting: PlatformSetting; onClose: () => void }) {
  const [value, setValue] = useState(setting.value);
  const [step, setStep] = useState<Step>("edit");
  const [preview, setPreview] = useState<SettingPreview | null>(null);
  const previewMutation = usePreviewSetting();
  const update = useUpdateSetting(onClose);

  const isList = Array.isArray(setting.raw);
  const isSwitch = typeof setting.raw === "boolean" || /^(On|Off)$/.test(setting.value);
  const isApprovalSwitch = setting.key === "REQUIRE_POST_APPROVAL";
  const parsed = parseSettingValue(setting.raw, value);
  const invalid = value.trim() === "" ? "Enter a value" : parsed === null ? (isList ? "Enter at least one value, separated by commas or “·”" : "Enter a whole number") : undefined;
  const unchanged = value.trim() === setting.value;
  const affected = preview?.affectedItems ?? 0;
  const large = affected > SECOND_CONFIRM_OVER;
  const save = () => parsed !== null && update.mutate({ key: setting.key, value: parsed });
  const review = () => {
    if (parsed === null) return;
    previewMutation.mutate(
      { key: setting.key, value: parsed },
      {
        onSuccess: (p) => {
          setPreview(p);
          setStep("confirm");
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={update.isPending || previewMutation.isPending ? () => undefined : onClose}
      title={`Change ${setting.key}`}
      description={setting.description}
      footer={
        step === "edit" ? (
          <>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button variant="navy" disabled={Boolean(invalid) || unchanged} loading={previewMutation.isPending} onClick={review}>Review change</Button>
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
            <Button variant="danger" onClick={save} loading={update.isPending}>Yes, change {formatNumber(affected)} live items</Button>
          </>
        )
      }
    >
      {step === "edit" && (
        <div className="space-y-4">
          <Field label="Current value">
            <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-sm">{setting.value === "" ? "Not set" : `${setting.value} ${setting.unit}`}</p>
          </Field>
          <Field
            label={setting.unit ? `New value (${setting.unit})` : "New value"}
            htmlFor="setting-value"
            error={invalid && value !== setting.value ? invalid : previewMutation.isError ? errorMessage(previewMutation.error) : undefined}
            hint={isList ? "Separate the values with commas or “·”." : undefined}
            required
          >
            {isSwitch ? (
              <Select id="setting-value" value={value} onChange={(e) => { setValue(e.target.value); previewMutation.reset(); }}>
                <option value="On">On</option>
                <option value="Off">Off</option>
              </Select>
            ) : (
              <Input id="setting-value" value={value} onChange={(e) => { setValue(e.target.value); previewMutation.reset(); }} inputMode={isList ? "text" : "numeric"} invalid={Boolean(invalid) || previewMutation.isError} />
            )}
          </Field>
          {isApprovalSwitch && (
            <Notice tone="info">
              Off (default): there is no approval queue. The automatic checks (content filter, banned words, link rules, plan limits) decide, and a post goes live at once unless a check flags it; a flagged post waits in the Review Queue as “Held by automatic check”. On: every new offer, event, auction and opportunity, and every material edit, waits for an admin to approve it. A post is still only public while it has paid days.
            </Notice>
          )}
          <p className="text-caption">Applies to new evaluations only (Rulebook 1.4.4). Every save creates a new numbered version.</p>
        </div>
      )}
      {step !== "edit" && preview && (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-4 rounded-xl bg-canvas p-4 text-center">
            <div><p className="text-caption">Old</p><p className="text-lg font-semibold">{preview.oldValue || "Not set"}</p></div>
            <ArrowRight className="h-5 w-5 text-muted" aria-hidden />
            <div><p className="text-caption">New</p><p className="text-lg font-semibold text-brand-700">{preview.newValue}</p></div>
          </div>
          <p className="text-sm">
            <strong className="tabular-nums">{formatNumber(affected)}</strong> live items are affected.
          </p>
          {setting.money && <Notice tone="warning">This is a money value. Every Super Admin is emailed when it changes (AP 10.1).</Notice>}
          {step === "second" && (
            <Notice tone="danger" title="Second confirmation required">
              <span className="inline-flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />This change affects more than 100 live items (Rulebook 1.4.6).</span>
            </Notice>
          )}
          {update.isError && <Notice tone="danger" title={errorMessage(update.error)} />}
        </div>
      )}
    </Modal>
  );
}
