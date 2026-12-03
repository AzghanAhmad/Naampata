import { createHash, randomBytes } from "node:crypto";
import type { FileStorage } from "./storage";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

/** Stores images on Cloudinary through its signed REST API (no SDK). The public URL is Cloudinary's secure CDN URL. */
export class CloudinaryStorage implements FileStorage {
  constructor(private readonly cfg: CloudinaryConfig) {}

  private sign(params: Record<string, string>) {
    const base = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");
    return createHash("sha1").update(base + this.cfg.apiSecret).digest("hex");
  }

  async save(data: Buffer, ext: string) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = `${this.cfg.folder ? `${this.cfg.folder}/` : ""}${randomBytes(16).toString("hex")}`;
    const signed = { public_id: publicId, timestamp };
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(data)], { type: `image/${ext === "jpg" ? "jpeg" : ext}` }), `upload.${ext}`);
    form.set("api_key", this.cfg.apiKey);
    form.set("timestamp", timestamp);
    form.set("public_id", publicId);
    form.set("signature", this.sign(signed));
    const res = await fetch(`https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/image/upload`, { method: "POST", body: form });
    const body = (await res.json().catch(() => ({}))) as { secure_url?: string; public_id?: string; error?: { message?: string } };
    if (!res.ok || !body.secure_url || !body.public_id) throw new Error(`Cloudinary upload failed: ${body.error?.message ?? res.status}`);
    return { key: body.public_id, url: body.secure_url };
  }

  async remove(key: string) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const form = new FormData();
    form.set("public_id", key);
    form.set("api_key", this.cfg.apiKey);
    form.set("timestamp", timestamp);
    form.set("signature", this.sign({ public_id: key, timestamp }));
    await fetch(`https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/image/destroy`, { method: "POST", body: form }).catch(() => undefined);
  }
}
