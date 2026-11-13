import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** The wordmark; the white variant is for navy backgrounds. Source files: public/logo.png, public/logo-white.png. */
export function Logo({ className, inverted, href = "/" }: { className?: string; inverted?: boolean; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center rounded-lg", className)} aria-label="naampata home">
      <Image src={inverted ? "/logo-white.png" : "/logo.png"} alt="naampata" width={918} height={195} priority className="h-8 w-auto sm:h-9" />
    </Link>
  );
}
