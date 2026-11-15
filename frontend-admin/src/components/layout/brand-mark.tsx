import Image from "next/image";
import { cn } from "@/lib/cn";

/** Always shown on navy, so it uses the white wordmark. Compact mode shows the square icon. */
export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  if (compact) {
    return <Image src="/icon-mark.png" alt="naampata" width={32} height={32} className={cn("h-8 w-8 shrink-0 rounded-lg", className)} />;
  }
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Image src="/logo-white.png" alt="naampata" width={918} height={195} priority className="h-7 w-auto self-start" />
      <span className="text-[11px] font-medium tracking-wider text-navy-100/60 uppercase">Admin panel</span>
    </div>
  );
}
