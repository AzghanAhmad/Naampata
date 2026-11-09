import { cn } from "@/lib/cn";

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-sm font-bold text-white" aria-hidden>
        N
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-sm font-semibold tracking-wide text-white">NAAMPATA</span>
          <span className="block text-[11px] font-medium tracking-wider text-navy-100/60 uppercase">Admin panel</span>
        </span>
      )}
    </div>
  );
}
