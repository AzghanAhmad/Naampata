import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join, basename } from "node:path";
import type { FileStorage } from "./storage";

/** Writes files to a directory the API serves at /uploads. On Railway the directory must be a mounted Volume. */
export class LocalDiskStorage implements FileStorage {
  constructor(
    private readonly dir: string,
    private readonly publicBase: string,
  ) {}

  async save(data: Buffer, ext: string) {
    await mkdir(this.dir, { recursive: true });
    const key = `${randomBytes(16).toString("hex")}.${ext}`;
    await writeFile(join(this.dir, key), data, { flag: "wx" });
    return { key, url: `${this.publicBase.replace(/\/+$/, "")}/uploads/${key}` };
  }

  async remove(key: string) {
    await unlink(join(this.dir, basename(key))).catch(() => undefined);
  }
}
