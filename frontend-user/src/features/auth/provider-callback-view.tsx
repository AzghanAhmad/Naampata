"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui";
import { FlowExpired } from "./flow-expired";
import { useAuthStep } from "./use-auth-step";
import { authService } from "@/services/auth.service";
import { safeReturnTo } from "./return-to";

/**
 * Landing page after the Google/Apple round trip (AL 3.2). The API puts a one-time ticket on the URL;
 * the page swaps it for the next step: signed in, link with password + code, or the consent screen.
 */
export function ProviderCallbackView() {
  const sp = useSearchParams();
  const ticket = sp.get("ticket");
  const returnTo = safeReturnTo(sp.get("returnTo"));
  const go = useAuthStep();
  const [failed, setFailed] = useState(!ticket);
  const started = useRef(false);

  useEffect(() => {
    if (!ticket || started.current) return;
    started.current = true;
    authService
      .providerResult(ticket)
      .then((step) => go(step, { returnTo, purpose: "LINK_PROVIDER" }))
      .catch(() => setFailed(true));
  }, [ticket, returnTo, go]);

  return failed ? <FlowExpired /> : <Skeleton className="h-64 rounded-2xl" />;
}
