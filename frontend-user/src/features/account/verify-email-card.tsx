"use client";

import { useMutation } from "@tanstack/react-query";
import { MailWarning } from "lucide-react";
import { Button, Card, CardBody, Notice } from "@/components/ui";
import { authErrorText } from "@/features/auth/errors";
import { authService } from "@/services/auth.service";
import { AL_TEXT } from "@/constants/auth";

/**
 * AL 3.1 step 6 / AL 5.1: an Unverified account is read-only until the emailed link is opened (/verify-email?token=...);
 * it can ask for a new link here at any time. Verifying sends "Your account is verified. You can now post." (AL 10).
 */
export function VerifyEmailCard() {
  const send = useMutation({ mutationFn: () => authService.resendVerification() });

  return (
    <Card className="border-amber-200">
      <CardBody className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-warning">
            <MailWarning className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="text-card-title">{AL_TEXT.verifyToPost}</p>
            <p className="text-meta">Open the link in the email we sent you. Until then you can browse but not post.</p>
          </div>
        </div>
        {send.isError && <Notice tone="danger">{authErrorText(send.error)}</Notice>}
        {send.isSuccess && <Notice tone="success">Verification email sent. Check your inbox and spam.</Notice>}
        <Button loading={send.isPending} onClick={() => send.mutate()}>
          {send.isSuccess ? "Send again" : "Send link"}
        </Button>
      </CardBody>
    </Card>
  );
}
