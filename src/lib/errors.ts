import { NextResponse } from "next/server";
import { ZodError } from "zod";

/**
 * Wraps an API route handler with consistent error handling.
 * Catches ZodError (400), known ApiError throws, and unexpected errors (500).
 */
export function withErrorHandler(
  handler: (req: Request, ctx?: unknown) => Promise<NextResponse>
) {
  return async (req: Request, ctx?: unknown) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ZodError) {
        return NextResponse.json(
          { error: "Validation failed", details: err.flatten() },
          { status: 400 }
        );
      }

      if (err instanceof ApiError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.statusCode }
        );
      }

      console.error("[API Error]", err);
      return NextResponse.json(
        { error: "An unexpected error occurred" },
        { status: 500 }
      );
    }
  };
}

/**
 * Structured API error that can be thrown anywhere in the request lifecycle.
 */
export class ApiError extends Error {
  constructor(
    public readonly message: string,
    public readonly statusCode: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** 400 Bad Request */
export const badRequest = (msg: string, code?: string) =>
  new ApiError(msg, 400, code);

/** 404 Not Found */
export const notFound = (msg: string) => new ApiError(msg, 404, "NOT_FOUND");

/** 409 Conflict — insufficient stock */
export const insufficientStock = () =>
  new ApiError(
    "Not enough stock available to fulfil this reservation.",
    409,
    "INSUFFICIENT_STOCK"
  );

/** 410 Gone — reservation has expired */
export const reservationExpired = () =>
  new ApiError(
    "This reservation has already expired.",
    410,
    "RESERVATION_EXPIRED"
  );

/** 422 Unprocessable Entity — reservation in wrong state */
export const invalidState = (msg: string) =>
  new ApiError(msg, 422, "INVALID_STATE");
