/**
 * Production-ready custom application error class.
 *
 * Extends the native Error with an HTTP `statusCode` so the global
 * error handler can respond with the correct HTTP status instead of
 * always returning 500.
 *
 * Usage:
 *   throw new AppError(httpStatus.NOT_FOUND, "User not found");
 *   throw new AppError(httpStatus.UNAUTHORIZED, "Invalid credentials");
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(statusCode: number, message: string, isOperational = true) {
    super(message);

    this.statusCode = statusCode;
    this.isOperational = isOperational;

    // Maintains proper stack trace in V8 (Node.js / Chrome)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AppError);
    }

    // Restore prototype chain so `instanceof AppError` works correctly
    // after TypeScript compiles to ES5.
    Object.setPrototypeOf(this, AppError.prototype);
    this.name = "AppError";
  }
}
