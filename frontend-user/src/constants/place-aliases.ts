/**
 * NO BACKEND YET: admin-editable place aliases (S 4.3.10, Rulebook 4.4.7.1). The selector offers the official
 * name, so an alias maps to a city name (the API's city ids are generated, so ids cannot be listed here).
 */
export const placeAliases: Record<string, string> = {
  nyc: "New York",
  "big apple": "New York",
  atx: "Austin",
  chi: "Chicago",
  "chi-town": "Chicago",
  "mile high": "Denver",
};
