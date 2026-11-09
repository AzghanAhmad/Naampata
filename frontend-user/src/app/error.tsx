"use client";

import { ErrorState } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="container-page py-20">
      <ErrorState title="This page didn't load" description="Something went wrong on our side. Try again in a moment, or contact us if it keeps happening." onRetry={reset} />
    </main>
  );
}
