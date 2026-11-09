"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { isBotChallenge } from "./errors";

/**
 * AL 6.5 / Rulebook 7.6.5: Join, Sign-in, Forgot password, Contact Us (and the public deletion page)
 * show the standard bot challenge only after rapid-fire attempts, never on the first one.
 */
export function useBotChallenge() {
  const [required, setRequired] = useState(false);
  const [token, setToken] = useState<string>();
  return {
    required,
    token,
    /** Returns true when the error was the API asking for a challenge. */
    handle(err: unknown) {
      if (!isBotChallenge(err)) return false;
      setRequired(true);
      setToken(undefined);
      return true;
    },
    solved(t: string) {
      setToken(t);
    },
    /** A token is single-use; the next rapid attempt asks again. */
    consume() {
      const t = token;
      setToken(undefined);
      setRequired(false);
      return t;
    },
  };
}

/**
 * Placeholder for the challenge widget.
 * TODO(spec): the challenge provider is named in the Technical Stack, not in AL; wire its widget
 * here. Rulebook 7.6.5: three failed or abandoned challenges in a row stop the action for the day
 * (the API answers with BOT_CHALLENGE_BLOCKED); the account is never suspended for it.
 */
export function BotChallenge({ challenge }: { challenge: ReturnType<typeof useBotChallenge> }) {
  if (!challenge.required) return null;
  const done = !!challenge.token;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3" role="group" aria-label="Security check">
      <span className="flex items-center gap-2 text-sm text-ink">
        <ShieldCheck className="h-4 w-4 text-navy-700" aria-hidden />
        {done ? "Security check complete." : "Please complete a quick security check."}
      </span>
      {!done && (
        <Button size="sm" variant="secondary" onClick={() => challenge.solved(`bot-${Date.now()}`)}>
          I&apos;m not a robot
        </Button>
      )}
    </div>
  );
}
