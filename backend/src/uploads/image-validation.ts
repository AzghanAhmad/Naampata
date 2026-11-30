import { BadRequestException } from "@nestjs/common";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** The file's real type from its first bytes. The client-sent mime type and file name are never trusted. */
export function sniffImage(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Throws a 400 unless the upload is a JPEG, PNG or WebP of at most 5 MB. Returns the safe extension. */
export function validateImage(file: { buffer?: Buffer; size?: number; mimetype?: string } | undefined): { ext: string; mime: string } {
  if (!file || !file.buffer || file.buffer.length === 0) throw new BadRequestException("Choose an image to upload.");
  if (file.buffer.length > MAX_IMAGE_BYTES) throw new BadRequestException("The image is larger than 5 MB.");
  const mime = sniffImage(file.buffer);
  if (!mime || !TYPES[mime]) throw new BadRequestException("Only JPEG, PNG or WebP images can be uploaded.");
  if (file.mimetype && TYPES[file.mimetype] === undefined) throw new BadRequestException("Only JPEG, PNG or WebP images can be uploaded.");
  return { ext: TYPES[mime], mime };
}
