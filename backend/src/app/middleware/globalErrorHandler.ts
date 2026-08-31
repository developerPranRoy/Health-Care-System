import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { Prisma } from "../../generated/prisma/client";
import config from "../config";
import { AppError } from "../errors/AppError";

export const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (config.node_env === "development") {
    console.error("Global Error Handler →", err);
  }

  // Defaults
  let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR;
  let message = "Internal Server Error";
  let errorName = "InternalServerError";

  // ── 1. Our own operational errors ────────────────────────────────────────
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errorName = err.name;
  }

  // ── 2. Prisma known errors ────────────────────────────────────────────────
  else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    statusCode = httpStatus.BAD_REQUEST;
    errorName = "PrismaClientKnownRequestError";

    switch (err.code) {
      case "P2002":
        message = "A record with that value already exists (duplicate key).";
        break;
      case "P2003":
        message = "Foreign key constraint failed on the field.";
        break;
      case "P2025":
        message =
          "Record not found. The operation depends on a record that does not exist.";
        break;
      default:
        message = `Database error (code ${err.code}).`;
    }
  }

  // ── 3. Prisma validation error ────────────────────────────────────────────
  else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = httpStatus.BAD_REQUEST;
    errorName = "PrismaClientValidationError";
    message = "Incorrect field type or missing required fields.";
  }

  // ── 4. Prisma initialisation error ───────────────────────────────────────
  else if (err instanceof Prisma.PrismaClientInitializationError) {
    errorName = "PrismaClientInitializationError";

    if (err.errorCode === "P1000") {
      statusCode = httpStatus.UNAUTHORIZED;
      message = "Database authentication failed. Please check credentials.";
    } else if (err.errorCode === "P1001") {
      statusCode = httpStatus.SERVICE_UNAVAILABLE;
      message = "Cannot reach the database server.";
    } else {
      statusCode = httpStatus.INTERNAL_SERVER_ERROR;
      message = "Database initialisation error.";
    }
  }

  // ── 5. Prisma unknown request error ──────────────────────────────────────
  else if (err instanceof Prisma.PrismaClientUnknownRequestError) {
    statusCode = httpStatus.INTERNAL_SERVER_ERROR;
    errorName = "PrismaClientUnknownRequestError";
    message = "An unknown error occurred during query execution.";
  }

  // ── 6. Generic JS Error ───────────────────────────────────────────────────
  else if (err instanceof Error) {
    // Plain errors are unexpected — keep 500 but surface message in dev
    errorName = err.name ?? "Error";
    message =
      config.node_env === "development"
        ? err.message
        : "Internal Server Error";
  }

  // ── Build response ────────────────────────────────────────────────────────
  const isDev = config.node_env === "development";

  res.status(statusCode).json({
    success: false,
    statusCode,
    name: isDev ? errorName : "Error",
    message: isDev ? message : statusCode < 500 ? message : "Internal Server Error",
    ...(isDev && { stack: err instanceof Error ? err.stack : undefined }),
  });
};
