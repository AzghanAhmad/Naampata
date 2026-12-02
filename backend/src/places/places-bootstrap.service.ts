import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { loadReferencePlaces } from "./places-data";

/**
 * Makes sure the place picker is never empty: on every start, missing countries and major cities are added
 * (existing rows are left alone, so admin edits survive). It is a no-op once the data is there, needs no migration
 * and never blocks or fails the start. Turn it off with PLACES_BOOTSTRAP=false.
 */
@Injectable()
export class PlacesBootstrapService implements OnApplicationBootstrap {
  private readonly log = new Logger(PlacesBootstrapService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    if (process.env.PLACES_BOOTSTRAP === "false" || process.env.NODE_ENV === "test") return;
    try {
      const added = await loadReferencePlaces(this.prisma);
      if (added.countries || added.cities) this.log.log(`Added ${added.countries} countries and ${added.cities} cities to the place list.`);
    } catch (e) {
      this.log.warn(`Place bootstrap skipped: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
