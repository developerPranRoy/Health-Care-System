import { Request, Response } from "express"
import { catchAsync } from "../../utils/catchAsync"
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from 'http-status';
import { AppError } from "../../errors/AppError";
import { UserServices } from "./user.service";

const uploadImageProfile = catchAsync(async (req: Request, res: Response) => {
    console.log(req.file);
    if (!req.file) {
        throw new AppError(httpStatus.BAD_REQUEST, "No file uploaded")
    }
    const userId = req.user?.userId

    const result = await UserServices.uploadImageProfileDB(req.file?.buffer, userId!)


    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Image Uploaded successfully",
        data: result,
    });
})

export const UserController = {
    uploadImageProfile
}