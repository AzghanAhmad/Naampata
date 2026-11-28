import { Global, Injectable, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../../config/configuration";
import { GeoPoint, isHomeBased, shownPoint, validPoint } from "./shown-point";

/** Decides which coordinates a stranger may see for a business. The exact pin never leaves the owner's own views. */
@Injectable()
export class ShownPointService {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get secret(): string {
    // Derived from an existing secret with a fixed label, so no extra setting is needed and the key is not reused as-is.
    return `${this.config.get("jwt", { infer: true }).refreshSecret}:geo-shown-point`;
  }

  /** The point to show publicly, or null when there is no valid pin. Home-based listings get the shown point. */
  publicPoint(business: { id: string; operatingModes: readonly string[] }, lat: number | null, lng: number | null): GeoPoint | null {
    if (!validPoint(lat, lng)) return null;
    const pin = { lat: lat as number, lng: lng as number };
    return isHomeBased(business.operatingModes) ? shownPoint(this.secret, business.id, pin) : pin;
  }
}

@Global()
@Module({ providers: [ShownPointService], exports: [ShownPointService] })
export class GeoModule {}
