import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";

/** Argon2id with the OWASP minimum floor (TS 6.2): 19 MiB, 2 passes, 1 thread. Raise memory after benchmarking in production. */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class PasswordService {
  private dummy?: Promise<string>;

  hash(password: string): Promise<string> {
    return argon2.hash(password, OPTIONS);
  }

  async verify(hash: string | null | undefined, password: string): Promise<boolean> {
    if (!hash) return false;
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Spends the same time as a real check, so an unknown email cannot be told apart by response time. */
  async verifyDummy(password: string): Promise<void> {
    this.dummy ??= this.hash("naampata-dummy-password");
    await this.verify(await this.dummy, password);
  }
}
