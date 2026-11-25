import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { map, Observable } from "rxjs";
import { PaginatedResult } from "../utils/pagination";

/** { success: true, data } for single results and { success: true, data, meta } for PaginatedResult. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((result) => {
        if (result instanceof PaginatedResult) return { success: true, data: result.data, meta: result.meta };
        return { success: true, data: result === undefined ? null : result };
      }),
    );
  }
}
