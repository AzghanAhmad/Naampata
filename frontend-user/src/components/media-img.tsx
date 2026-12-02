"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { absoluteMediaUrl } from "@/services/mappers";
import { cn } from "@/lib/cn";

/** A plain <img> for owner photos: the URL is made absolute, and a photo that fails to load shows a quiet placeholder instead of alt text. */
export function MediaImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span role="img" aria-label={alt || "Photo unavailable"} className={cn("inline-flex items-center justify-center bg-canvas text-muted", className)}>
        <ImageOff className="h-5 w-5" aria-hidden />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={absoluteMediaUrl(src)} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
}
