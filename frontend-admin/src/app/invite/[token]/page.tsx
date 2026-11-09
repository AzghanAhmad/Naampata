"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Field, Input, Notice, toast } from "@/components/ui";
import { OtpInput } from "@/components/forms/otp-input";
import { authService } from "@/services/auth.service";
import { MOCK_TOTP_SECRET } from "@/services/mock/people";
import { errorMessage } from "@/lib/api-client";

/** AP 3.5: the emailed link (valid 24 hours) lets a new admin set a password and 2FA, then they are Active. */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const info = useQuery({ queryKey: ["invite", token], queryFn: () => authService.inviteInfo(token), refetchInterval: false });
  const accept = useMutation({
    mutationFn: () => authService.acceptInvite(token, password, code),
    onSuccess: () => {
      toast.success("You are active", "Sign in with your new password and code.");
      router.replace("/login");
    },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
  const tooShort = password.length > 0 && password.length < 12;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h1 className="text-section-title">Join the NAAMPATA panel</h1>
        {info.isPending && <p className="text-meta">Checking your link…</p>}
        {info.data?.status === "expired" && <Notice tone="danger" title="This link has expired">Invitation links last 24 hours. Ask a Super Admin to re-invite you.</Notice>}
        {info.data?.status === "invalid" && <Notice tone="danger" title="This link is not valid">Ask a Super Admin for a new invitation.</Notice>}
        {info.data?.status === "valid" && (
          <form onSubmit={(e) => { e.preventDefault(); if (!tooShort && password && code.length === 6) accept.mutate(); }} className="space-y-4" noValidate>
            <p className="text-meta">{info.data.name} · {info.data.email}</p>
            <Field label="New password" htmlFor="inv-pw" required error={tooShort ? "Admin passwords have at least 12 characters" : undefined} hint="At least 12 characters, checked against a list of leaked passwords.">
              <Input id="inv-pw" type="password" autoComplete="new-password" maxLength={64} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <p className="text-sm">Add this key to an authenticator app, then enter the code:</p>
            <p className="rounded-xl border border-dashed border-navy-600 bg-navy-50 p-3 text-center font-mono tracking-widest select-all">{MOCK_TOTP_SECRET}</p>
            <OtpInput value={code} onChange={setCode} disabled={accept.isPending} />
            <Button type="submit" variant="navy" size="lg" className="w-full" loading={accept.isPending} disabled={!password || tooShort || code.length !== 6}>Activate my account</Button>
          </form>
        )}
      </div>
    </main>
  );
}
