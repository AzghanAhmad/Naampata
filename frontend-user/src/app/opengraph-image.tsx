import { ImageResponse } from "next/og";

export const alt = "NAAMPATA - Find local businesses near you";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default 1200x630 share preview used by every page (Open Graph). */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0b1f3a", color: "#ffffff" }}>
        <div style={{ display: "flex", fontSize: 128, fontWeight: 800, letterSpacing: -4 }}>NAAMPATA</div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 40, color: "#cbd5e1" }}>Find local businesses near you</div>
        <div style={{ display: "flex", marginTop: 40, width: 120, height: 8, borderRadius: 4, background: "#ff7a30" }} />
      </div>
    ),
    size,
  );
}
