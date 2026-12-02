import { Injectable, Optional } from "@nestjs/common";
import { CatalogListsService } from "../catalog/catalog-lists.service";
import { SettingsService } from "../settings/settings.service";

export const DEFAULT_BANNED_WORDS = ["scam", "fraud", "idiot", "stupid", "fuck", "shit", "bitch", "whatsapp me", "http://", "https://"];

/** A very small word filter. Text that trips it stays in Checking for the moderation queue. */
@Injectable()
export class ContentFilterService {
  constructor(
    private readonly settings: SettingsService,
    @Optional() private readonly lists?: CatalogListsService,
  ) {}

  async passes(...texts: (string | null | undefined)[]): Promise<boolean> {
    const base = await this.settings.get<string[]>("REVIEW_BANNED_WORDS", DEFAULT_BANNED_WORDS);
    // The Banned words list an admin edits under Lists adds to the built-in words.
    const listed = await this.lists?.values("banned-words").catch(() => [] as string[]);
    const words = [...base, ...(listed ?? [])];
    const hay = texts.filter(Boolean).join(" \n ").toLowerCase();
    if (!hay) return true;
    return !words.some((w) => w && hay.includes(w.toLowerCase()));
  }
}
