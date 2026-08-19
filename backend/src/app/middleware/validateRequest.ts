import { z } from "zod";
import { catchAsync } from "../utils/catchAsync";
import { Request, Response, NextFunction } from "express";

export const validateRequest = (zodSchema: z.ZodObject<any>) => {
    return catchAsync(
        async (req: Request, res: Response, next: NextFunction) => {
            const payload = req.body ?? {};

            const validatedData = await zodSchema.safeParseAsync(payload);

            if (!validatedData.success) {
                console.log(validatedData.error);

                throw new Error("Invalid request data", {
                    cause: validatedData.error,
                });
            }

            req.body = validatedData.data;

            next();
        }
    );
};