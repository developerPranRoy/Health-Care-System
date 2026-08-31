import { z } from "zod";
import { catchAsync } from "../utils/catchAsync";
import { Request, Response, NextFunction } from "express";
import httpStatus from "http-status";
import { AppError } from "../errors/AppError";

export const validateRequest = (zodSchema: z.ZodObject<any>) => {
    return catchAsync(
        async (req: Request, res: Response, next: NextFunction) => {
            const payload = req.body ?? {};

            const validatedData = await zodSchema.safeParseAsync(payload);

            if (!validatedData.success) {
                // Surface the first Zod issue as the error message so the
                // client gets something actionable, not just "Invalid request data".
                const firstIssue = validatedData.error.issues[0];
                const message = firstIssue
                    ? `${firstIssue.path.join(".") || "body"}: ${firstIssue.message}`
                    : "Invalid request data";

                throw new AppError(httpStatus.BAD_REQUEST, message);
            }

            req.body = validatedData.data;

            next();
        }
    );
};
