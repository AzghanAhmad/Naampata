import { BadRequestException } from "@nestjs/common";
import { MAX_IMAGE_BYTES, sniffImage, validateImage } from "./image-validation";

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)]);

describe("image validation", () => {
  it("accepts jpeg, png and webp by their bytes", () => {
    expect(validateImage({ buffer: jpg, mimetype: "image/jpeg" }).ext).toBe("jpg");
    expect(validateImage({ buffer: png, mimetype: "image/png" }).ext).toBe("png");
    expect(validateImage({ buffer: webp, mimetype: "image/webp" }).ext).toBe("webp");
  });
  it("rejects a missing or empty file", () => {
    expect(() => validateImage(undefined)).toThrow(BadRequestException);
    expect(() => validateImage({ buffer: Buffer.alloc(0) })).toThrow(BadRequestException);
  });
  it("rejects files over 5 MB", () => {
    expect(() => validateImage({ buffer: Buffer.concat([jpg, Buffer.alloc(MAX_IMAGE_BYTES)]), mimetype: "image/jpeg" })).toThrow(/5 MB/);
  });
  it("rejects non-images even when the client claims an image type", () => {
    expect(() => validateImage({ buffer: Buffer.from("<svg onload=alert(1)>"), mimetype: "image/png" })).toThrow(BadRequestException);
    expect(sniffImage(Buffer.from("GIF89a"))).toBeNull();
  });
  it("rejects a declared type that is not allowed", () => {
    expect(() => validateImage({ buffer: png, mimetype: "image/svg+xml" })).toThrow(BadRequestException);
  });
});
