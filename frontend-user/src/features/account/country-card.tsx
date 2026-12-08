"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Notice, Select, toast } from "@/components/ui";
import { userService } from "@/services/user.service";
import { geoService } from "@/services/geo.service";
import { useAuthStore } from "@/stores/auth.store";
import { authErrorText, errorCode } from "@/features/auth/errors";
import { formatDateTime } from "@/lib/format";
import type { User } from "@/types/user";

/**
 * AL 4.5 Country: set at join from the device region or IP (AL 3.1 step 7); changeable at most once
 * per rolling 24 hours. The time zone becomes the capital's (Rulebook 7.6.3), and a time-zone change
 * never resets or shortens the current daily-limit period.
 */
export function CountryCard({ user }: { user: User }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const countries = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const [value, setValue] = useState(user.countryCode);
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: userService.updateCountry,
    onSuccess: (p) => {
      patchUser(p);
      setConfirming(false);
      toast.success("Country changed");
    },
    onError: () => setConfirming(false),
  });
  const nextAt = user.countryChangeAvailableAt && new Date(user.countryChangeAvailableAt).getTime() > Date.now() ? user.countryChangeAvailableAt : null;
  const tooSoonAt = errorCode(save.error) === "COUNTRY_CHANGE_TOO_SOON" && save.error instanceof ApiError ? save.error.message : null;
  const lockedUntil = nextAt ?? tooSoonAt;
  const name = (code: string) => countries.data?.find((c) => c.code === code)?.name ?? code;

  return (
    <Card>
      <CardHeader title="Country" description={`Time zone: ${user.timeZone} (your country's capital).`} />
      <CardBody className="space-y-4">
        {save.isError && !tooSoonAt && <Notice tone="danger">{authErrorText(save.error)}</Notice>}
        {/* TODO(spec): AL 4.5 sets the once-per-24-hours limit but gives no wording for it. */}
        {lockedUntil && <Notice tone="info">You can change your country again after {formatDateTime(lockedUntil)}.</Notice>}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Country" htmlFor="ct-country" className="flex-1" hint="You can change this once every 24 hours.">
            <Select id="ct-country" value={value} disabled={!!lockedUntil} onChange={(e) => setValue(e.target.value)}>
              {!user.countryCode && <option value="">Choose your country</option>}
              {countries.data?.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button disabled={!value || value === user.countryCode || !!lockedUntil} onClick={() => setConfirming(true)}>
            Change
          </Button>
        </div>
      </CardBody>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => save.mutate(value)}
        loading={save.isPending}
        title={`Change country to ${name(value)}?`}
        description="Your time zone becomes that country's capital's. You can't change your country again for 24 hours."
        confirmLabel="Change country"
      />
    </Card>
  );
}
