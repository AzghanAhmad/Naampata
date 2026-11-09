import Link from "next/link";
import { cn } from "@/lib/cn";

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2 rounded-lg", className)} aria-label="NAAMPATA home">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-500 text-sm font-bold text-white shadow-sm" aria-hidden>
        N
      </span>
      <span className={cn("text-lg font-bold tracking-tight", inverted ? "text-white" : "text-navy-900")}>
        NAAM<span className="text-brand-500">PATA</span>
      </span>
    </Link>
  );
}
