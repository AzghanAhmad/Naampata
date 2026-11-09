"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Undo2 } from "lucide-react";
import { ButtonLink, Notice, Skeleton } from "@/components/ui";
import { NewPasswordForm } from "./new-password-form";
import { CodeStep } from "./code-step";
import { errorCode, authErrorText } from "./errors";
import { authService, type CodeChallenge } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AL_TEXT } from "@/constants/auth";

type Stage = { kind: "PASSWORD" } | { kind: "CODE"; password: string; challenge: CodeChallenge } | { kind: "DONE" };

/**
 * AL 3.9 step 4: the page behind "Undo this change" in the warning sent to the OLD email. Works once,
 * for 7 days. It puts the old email back as the login, ends every session, removes every known-device
 * key, and asks for a new password confirmed by a code sent to the old email. The new email is
 * released at once. After 7 days or a second use: "This link has expired. Contact us." (AL 13).
 */
export function UndoEmailView() {
  const token = useSearchParams().get("token") ?? "";
  const setUser = useAuthStore((s) => s.setUser);
  const [stage, setStage] = useState<Stage>({ kind: "PASSWORD" });
  const [sendError, setSendError] = useState<string>();
  const [expired, setExpired] = useState(false);
  const status = useQuery({ queryKey: ["undo-email", token], queryFn: () => authService.undoEmailStatus(token), enabled: !!token, retry: false });

  if (!token || errorCode(status.error) === "LINK_EXPIRED" || expired) return <Expired />;
  if (status.isPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (status.isError) return <Notice tone="danger">{authErrorText(status.error)}</Notice>;

  if (stage.kind === "DONE") {
    // TODO(spec): AL 3.9 gives no wording for the finished Undo page.
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
        <h1 className="mt-4 text-page-title">Your login email is back</h1>
        <p className="mt-2 text-meta">{status.data.maskedOldEmail} is your login again. Every device was signed out. Sign in with your new password.</p>
        <ButtonLink href="/login" className="mt-6">
          Sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-50 text-navy-700">
        <Undo2 className="h-6 w-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-page-title">Undo this change</h1>
      <p className="mt-2 text-meta">This puts {status.data.maskedOldEmail} back as your login and signs out every device. Choose a new password to finish.</p>
      {sendError && <Notice tone="danger" className="mt-4">{sendError}</Notice>}
      {stage.kind === "PASSWORD" ? (
        <NewPasswordForm
          className="mt-8"
          submitLabel="Send code"
          onSubmit={async (password) => {
            setSendError(undefined);
            try {
              const challenge = await authService.undoEmailSendCode(token);
              setStage({ kind: "CODE", password, challenge });
            } catch (e) {
              if (errorCode(e) === "LINK_EXPIRED") setExpired(true);
              else setSendError(authErrorText(e));
            }
          }}
        />
      ) : (
        <CodeStep
          className="mt-6 text-center"
          challenge={stage.challenge}
          verify={async (code) => {
            await authService.undoEmailComplete(token, stage.challenge.challengeId, code, stage.password);
            setUser(null);
            setStage({ kind: "DONE" });
          }}
          resend={authService.resendCode}
        />
      )}
    </div>
  );
}

function Expired() {
  return (
    <div className="text-center">
      <h1 className="text-page-title">{AL_TEXT.undoExpired}</h1>
      <p className="mt-4">
        <Link href="/contact" className="font-medium text-brand-600 hover:underline">
          Contact us
        </Link>
      </p>
    </div>
  );
}
