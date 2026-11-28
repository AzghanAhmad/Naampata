"use client";

import { useMemo } from "react";
import { qrMatrix } from "@/lib/qr";

const QUIET_ZONE = 4;

/**
 * Draws `value` as a QR code on a white card (scanners need dark on light, whatever the theme). It is drawn in the
 * browser; the value is never sent anywhere or written to storage.
 */
export function QrCode({ value, label, size = 192 }: { value: string; label: string; size?: number }) {
  const path = useMemo(() => {
    try {
      const matrix = qrMatrix(value);
      const parts: string[] = [];
      matrix.forEach((row, y) => {
        let x = 0;
        while (x < row.length) {
          if (!row[x]) {
            x += 1;
            continue;
          }
          let end = x;
          while (end < row.length && row[end]) end += 1;
          parts.push(`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h${end - x}v1h-${end - x}z`);
          x = end;
        }
      });
      return { d: parts.join(""), modules: matrix.length };
    } catch {
      return null;
    }
  }, [value]);

  if (!path) return <p className="text-meta">The code could not be drawn. Use the key below instead.</p>;
  const total = path.modules + QUIET_ZONE * 2;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${total} ${total}`} width={size} height={size} className="mx-auto rounded-xl border border-line bg-white" shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}
