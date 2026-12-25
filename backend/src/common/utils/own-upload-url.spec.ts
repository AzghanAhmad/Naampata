import { isOwnUploadUrl } from "./own-upload-url";

describe("isOwnUploadUrl", () => {
  const cfg = { publicBase: "https://api.example.com/", cloudinary: { cloudName: "demo" } };
  it("accepts local-disk and Cloudinary uploads", () => {
    expect(isOwnUploadUrl("https://api.example.com/uploads/a.jpg", cfg)).toBe(true);
    expect(isOwnUploadUrl("https://res.cloudinary.com/demo/image/upload/a.jpg", cfg)).toBe(true);
  });
  it("rejects foreign hosts, look-alikes and missing config", () => {
    expect(isOwnUploadUrl("https://evil.com/uploads/a.jpg", cfg)).toBe(false);
    expect(isOwnUploadUrl("https://api.example.com.evil.com/uploads/a.jpg", cfg)).toBe(false);
    expect(isOwnUploadUrl("https://res.cloudinary.com/other/a.jpg", cfg)).toBe(false);
    expect(isOwnUploadUrl("https://api.example.com/uploads/a.jpg", undefined)).toBe(false);
  });
});
