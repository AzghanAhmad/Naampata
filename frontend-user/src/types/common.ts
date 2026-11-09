export type ID = string;
export type ISODate = string;

/** Keyset pagination: the API pages "after this ID", never by page number (Technical Stack 4.6). */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  /** Exact up to a cap; search shows "500+" beyond it (Search S). */
  total?: number;
}

export interface CursorParams {
  cursor?: string;
  limit?: number;
}

export type TimeWindow = "7d" | "30d" | "all";

export interface Place {
  countryCode: string;
  countryName: string;
  cityId?: string;
  cityName?: string;
  regionId?: string;
  regionName?: string;
}
