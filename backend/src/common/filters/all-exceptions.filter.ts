import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

/** One error shape for every failure. Internal details (stack traces, SQL, driver messages) never reach the client. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("Exceptions");

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const body = this.toBody(exception);

    if (body.statusCode >= 500) this.logger.error(`${req.method} ${req.url} -> ${body.statusCode}`, exception instanceof Error ? exception.stack : String(exception));

    res.status(body.statusCode).json({
      success: false,
      error: body,
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }

  private toBody(e: unknown): ErrorBody {
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const r = e.getResponse();
      const message = typeof r === "string" ? r : Array.isArray((r as { message?: unknown }).message) ? "Validation failed" : String((r as { message?: string }).message ?? e.message);
      const details = typeof r === "object" && Array.isArray((r as { message?: unknown }).message) ? (r as { message: string[] }).message : undefined;
      const code = typeof r === "object" && (r as { code?: string }).code ? (r as { code: string }).code : HttpStatus[status] ?? "ERROR";
      return { statusCode: status, code, message, details };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      switch (e.code) {
        case "P2002":
          return { statusCode: 409, code: "CONFLICT", message: "That value is already in use.", details: { fields: e.meta?.target } };
        case "P2025":
          return { statusCode: 404, code: "NOT_FOUND", message: "The record was not found." };
        case "P2003":
          return { statusCode: 409, code: "CONFLICT", message: "This record is still referenced by other data." };
        default:
          return { statusCode: 500, code: "DATABASE_ERROR", message: "Something went wrong. Try again in a moment." };
      }
    }
    if (e instanceof Prisma.PrismaClientValidationError || e instanceof Prisma.PrismaClientInitializationError) {
      return { statusCode: 500, code: "DATABASE_ERROR", message: "Something went wrong. Try again in a moment." };
    }
    return { statusCode: 500, code: "INTERNAL_ERROR", message: "Something went wrong. Try again in a moment." };
  }
}
