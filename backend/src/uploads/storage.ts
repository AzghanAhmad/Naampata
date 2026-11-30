/** Where uploaded files live. Local disk today; an S3-compatible store can implement the same two methods. */
export interface FileStorage {
  /** Stores the bytes under a new random name and returns the public URL. */
  save(data: Buffer, ext: string): Promise<{ key: string; url: string }>;
  /** Removes a stored file by key. Missing files are not an error. */
  remove(key: string): Promise<void>;
}

export const FILE_STORAGE = Symbol("FILE_STORAGE");
