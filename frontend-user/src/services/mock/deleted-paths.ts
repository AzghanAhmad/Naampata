// NO BACKEND YET: a list of deleted public paths for the edge to answer HTTP 410 (BL 3.16.5). The API has no such feed,
// so this stays a tiny static set read by middleware.ts only.
export const deletedListingPaths: ReadonlySet<string> = new Set(["/us/springfield/old-corner-diner-d3l7"]);
