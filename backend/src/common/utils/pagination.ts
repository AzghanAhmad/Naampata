import type { PaginationQueryDto } from "../dto/pagination.dto";

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Controllers return this for lists; the response interceptor turns it into { success, data, meta }. */
export class PaginatedResult<T> {
  constructor(
    public readonly data: T[],
    public readonly meta: PageMeta,
  ) {}
}

export function paginated<T>(data: T[], total: number, query: Pick<PaginationQueryDto, "page" | "limit">): PaginatedResult<T> {
  return new PaginatedResult(data, { page: query.page, limit: query.limit, total, totalPages: Math.max(1, Math.ceil(total / query.limit)) });
}

/** Prisma `skip` / `take` for a page query. */
export function pageArgs(query: Pick<PaginationQueryDto, "page" | "limit">) {
  return { skip: (query.page - 1) * query.limit, take: query.limit };
}

/** `orderBy` from a whitelist, so a client can never sort by an arbitrary column. */
export function orderByOf<K extends string>(query: Pick<PaginationQueryDto, "sortBy" | "sortOrder">, allowed: readonly K[], fallback: K) {
  const field = (query.sortBy && (allowed as readonly string[]).includes(query.sortBy) ? query.sortBy : fallback) as K;
  return { [field]: query.sortOrder ?? "desc" } as Record<K, "asc" | "desc">;
}
