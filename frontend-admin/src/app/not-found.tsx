import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonClasses } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-700">
          <Compass className="h-7 w-7" aria-hidden />
        </div>
        <p className="text-sm font-semibold text-brand-700">404</p>
        <h1 className="mt-1 text-section-title">This page does not exist</h1>
        <p className="mt-2 text-meta">The link may be old, or the item may have been decided and left the queue.</p>
        <Link href="/" className={buttonClasses("navy", "md", "mt-6")}>Back to the panel</Link>
      </div>
    </main>
  );
}
