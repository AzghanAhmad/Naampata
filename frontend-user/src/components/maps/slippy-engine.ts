import type { LatLng } from "./pin-picker";

/**
 * A small interactive map on OpenStreetMap tiles, used for the pin screen when no Google Maps key is configured
 * (TS 5.3: map display sits behind one module). It only draws tiles and a draggable pin: no search, no geocoding.
 * TODO(spec): OpenStreetMap's public tile servers are for light use; production should point TILE_URL at a hosted tile provider.
 */
const TILE = 256;
const MIN_Z = 2;
const MAX_Z = 19;
const TILE_URL = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

const project = (p: LatLng, z: number) => {
  const s = TILE * 2 ** z;
  const sin = Math.sin((Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
};
const unproject = (x: number, y: number, z: number): LatLng => {
  const s = TILE * 2 ** z;
  const n = Math.PI - (2 * Math.PI * y) / s;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: (x / s) * 360 - 180 };
};

export interface MapEngine {
  getPos(): LatLng;
  setPos(p: LatLng): void;
  panTo(p: LatLng): void;
  setZoom(z: number): void;
  getZoom(): number;
  destroy(): void;
}

const PIN_SVG =
  '<svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true"><path d="M17 41C17 41 31 26 31 15.5C31 7.5 24.7 1.5 17 1.5C9.3 1.5 3 7.5 3 15.5C3 26 17 41 17 41Z" fill="#ff7a30" stroke="#fff" stroke-width="2.5"/><circle cx="17" cy="15.5" r="5.5" fill="#fff"/></svg>';

function button(label: string, text: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.style.cssText = "display:block;width:34px;height:34px;background:#fff;border:1px solid #e2e8f0;font:600 20px/1 sans-serif;color:#0f172a;cursor:pointer";
  return b;
}

export function createSlippyEngine(el: HTMLElement, start: LatLng, zoom: number, h: { onDrag(p: LatLng): void; onZoom(z: number): void }): MapEngine {
  let center = start;
  let pos = start;
  let z = Math.max(MIN_Z, Math.min(MAX_Z, zoom));

  el.replaceChildren();
  el.style.position = "relative";
  el.style.overflow = "hidden";
  el.style.touchAction = "none";
  el.style.cursor = "grab";
  el.style.userSelect = "none";

  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0";
  const marker = document.createElement("div");
  marker.innerHTML = PIN_SVG;
  marker.style.cssText = "position:absolute;width:34px;height:42px;transform:translate(-50%,-100%);cursor:grab;z-index:3";
  marker.dataset.pin = "1";
  const controls = document.createElement("div");
  controls.style.cssText = "position:absolute;top:10px;right:10px;z-index:4;border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.25)";
  const plus = button("Zoom in", "+");
  const minus = button("Zoom out", "−");
  controls.append(plus, minus);
  const credit = document.createElement("a");
  credit.href = "https://www.openstreetmap.org/copyright";
  credit.target = "_blank";
  credit.rel = "noopener noreferrer";
  credit.textContent = "© OpenStreetMap contributors";
  credit.style.cssText = "position:absolute;right:0;bottom:0;z-index:4;background:rgba(255,255,255,.85);padding:2px 6px;font:11px sans-serif;color:#334155";
  el.append(layer, marker, controls, credit);

  const tiles = new Map<string, HTMLImageElement>();

  function render() {
    const w = el.clientWidth;
    const hh = el.clientHeight;
    const c = project(center, z);
    const tlx = c.x - w / 2;
    const tly = c.y - hh / 2;
    const n = 2 ** z;
    const keep = new Set<string>();
    for (let x = Math.floor(tlx / TILE); x <= Math.floor((tlx + w) / TILE); x++) {
      const wx = ((x % n) + n) % n;
      for (let y = Math.max(0, Math.floor(tly / TILE)); y <= Math.min(n - 1, Math.floor((tly + hh) / TILE)); y++) {
        const key = `${z}/${wx}/${y}/${x}`;
        keep.add(key);
        let img = tiles.get(key);
        if (!img) {
          img = document.createElement("img");
          img.alt = "";
          img.draggable = false;
          img.width = TILE;
          img.height = TILE;
          img.src = TILE_URL(z, wx, y);
          img.style.cssText = "position:absolute;max-width:none;pointer-events:none";
          tiles.set(key, img);
          layer.appendChild(img);
        }
        img.style.left = `${x * TILE - tlx}px`;
        img.style.top = `${y * TILE - tly}px`;
      }
    }
    for (const [key, img] of tiles) {
      if (!keep.has(key)) {
        img.remove();
        tiles.delete(key);
      }
    }
    const m = project(pos, z);
    marker.style.left = `${m.x - tlx}px`;
    marker.style.top = `${m.y - tly}px`;
  }

  function setZoom(next: number) {
    const clamped = Math.max(MIN_Z, Math.min(MAX_Z, next));
    if (clamped === z) return;
    z = clamped;
    render();
    h.onZoom(z);
  }

  let mode: "map" | "marker" | null = null;
  let moved = 0;
  let last = { x: 0, y: 0 };

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,a")) return;
    mode = (e.target as HTMLElement).closest("[data-pin]") ? "marker" : "map";
    moved = 0;
    last = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
    el.style.cursor = "grabbing";
  };
  const move = (e: PointerEvent) => {
    if (!mode) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    moved += Math.abs(dx) + Math.abs(dy);
    if (mode === "map") {
      const c = project(center, z);
      center = unproject(c.x - dx, c.y - dy, z);
    } else {
      const m = project(pos, z);
      pos = unproject(m.x + dx, m.y + dy, z);
    }
    render();
  };
  const up = (e: PointerEvent) => {
    if (!mode) return;
    if (mode === "marker") {
      h.onDrag(pos);
    } else if (moved < 4) {
      // A tap on the map places the pin there.
      const rect = el.getBoundingClientRect();
      const c = project(center, z);
      pos = unproject(c.x - el.clientWidth / 2 + (e.clientX - rect.left), c.y - el.clientHeight / 2 + (e.clientY - rect.top), z);
      render();
      h.onDrag(pos);
    }
    mode = null;
    el.style.cursor = "grab";
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    setZoom(z + (e.deltaY < 0 ? 1 : -1));
  };
  const zin = () => setZoom(z + 1);
  const zout = () => setZoom(z - 1);

  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("wheel", wheel, { passive: false });
  plus.addEventListener("click", zin);
  minus.addEventListener("click", zout);
  const ro = new ResizeObserver(render);
  ro.observe(el);
  render();

  return {
    getPos: () => pos,
    setPos(p) {
      pos = p;
      render();
    },
    panTo(p) {
      center = p;
      render();
    },
    setZoom,
    getZoom: () => z,
    destroy() {
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      tiles.clear();
      el.replaceChildren();
    },
  };
}
