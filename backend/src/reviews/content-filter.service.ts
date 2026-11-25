import { Injectable } from "@nestjs/common";
import { SettingsService } from "../settings/settings.service";

export const DEFAULT_BANNED_WORDS = ["scam", "fraud", "idiot", "stupid", "fuck", "shit", "bitch", "whatsapp me", "http://", "https://"];

/** A very small word filter. Text that trips it stays in Checking for the moderation queue. */
@Injectable()
export class ContentFilterService {
  constructor(private readonly settings: SettingsService) {}

  async passes(...texts: (string | null | undefined)[]): Promise<boolean> {
    const words = await this.settings.get<string[]>("REVIEW_BANNED_WORDS", DEFAULT_BANNED_WORDS);
    const hay = texts.filter(Boolean).join(" \n ").toLowerCase();
    if (!hay) return true;
    return !words.some((w) => w && hay.includes(w.toLowerCase()));
  }
}
