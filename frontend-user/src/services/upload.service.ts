import { api, ApiError } from "@/lib/api-client";

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

/** `POST /uploads`: sends one picked image to the API and returns its public URL. Needs a signed-in account. */
export const uploadService = {
  async image(file: File, signal?: AbortSignal): Promise<{ url: string }> {
    if (file.type && !ALLOWED.includes(file.type)) throw new ApiError(422, "UPLOAD_TYPE", "Photos must be JPG, PNG or WebP.");
    if (file.size > UPLOAD_MAX_BYTES) throw new ApiError(422, "UPLOAD_SIZE", "Each photo must be 5 MB or smaller.");
    const form = new FormData();
    form.append("file", file);
    return api.upload<{ url: string }>("/uploads", form, { signal });
  },
};
