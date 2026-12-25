export interface UploadsConfigLike {
  publicBase?: string;
  cloudinary?: { cloudName?: string };
}

/** True when the URL points at a file our own upload storage serves (local disk under publicBase, or our Cloudinary account). */
export function isOwnUploadUrl(url: string, uploads: UploadsConfigLike | undefined): boolean {
  if (!uploads) return false;
  const prefixes: string[] = [];
  if (uploads.publicBase) prefixes.push(`${uploads.publicBase.replace(/\/+$/, "")}/uploads/`);
  if (uploads.cloudinary?.cloudName) prefixes.push(`https://res.cloudinary.com/${uploads.cloudinary.cloudName}/`);
  return prefixes.some((p) => url.startsWith(p));
}
