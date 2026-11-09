"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MailWarning } from "lucide-react";
import { Button, Card, CardBody, Notice, toast } from "@/components/ui";
import { CodeStep } from "@/features/auth/code-step";
import { authErrorText } from "@/features/auth/errors";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL_TEXT } from "@/constants/auth";

/**
 * AL 3.1 step 6 / AL 5.1: an Unverified account is read-only until the code is entered; it can ask for
 * a new code here at any time. Verifying sends "Your account is verified. You can now post." (AL 10).
 */
export function VerifyEmailCard() {
  const setUser = useAuthStore((s) => s.setUser);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const start = useMutation({ mutationFn: authService.startEmailVerification, onSuccess: setChallenge });

  return (
    <Card className="border-amber-200">
      <CardBody className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-warning">
            <MailWarning className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="text-card-title">{AL_TEXT.verifyToPost}</p>
            <p className="text-meta">Enter the 6-digit code we email you. Until then you can browse but not post.</p>
          </div>
        </div>
        {start.isError && <Notice tone="danger">{authErrorText(start.error)}</Notice>}
        {challenge ? (
          <CodeStep
            className="text-center"
            challenge={challenge}
            verify={async (code) => {
              const step = await authService.verifyCode(challenge.challengeId, code);
              if (step.kind === "SIGNED_IN") setUser(step.user);
              toast.success("Your account is verified. You can now post.");
              setChallenge(null);
            }}
            resend={authService.resendCode}
          />
        ) : (
          <Button loading={start.isPending} onClick={() => start.mutate()}>
            Send code
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
