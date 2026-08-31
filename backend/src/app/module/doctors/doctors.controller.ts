import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { DoctorService } from "./doctors.service";
import httpStatus from 'http-status';
import { AppError } from "../../errors/AppError";
import { applyAsDoctorValidationZodSchema } from "./doctor.validation";


const applyAsDoctor = catchAsync(async (req: Request, res: Response) => {
    const files = req.files as {
        [fieldname: string]: Express.Multer.File[];
    };
    const resume = files?.resume?.[0] ?? null;
    const additionalFiles = files?.additionalFiles ?? [];


    const validatedData = applyAsDoctorValidationZodSchema.safeParse(JSON.parse(req.body.data))
    if (!validatedData.success) {
        throw new AppError(httpStatus.BAD_REQUEST, validatedData.error.issues[0].message)
    }

    const result = await DoctorService.applyAsDoctorDB(
        validatedData.data, resume, additionalFiles);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Apply As Doctor successfully",
        data: {
            result
        },
    });
});

const varifyDoctorEmail = catchAsync(async (req: Request, res: Response) => {

    const payload = req.body

    const result = await DoctorService.varifyDoctorEmailDB(payload)


    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: " Doctor Email Varified successfully",
        data: {
            result
        },
    });
});


const approveDoctor = catchAsync(async (req: Request, res: Response) => {

    const payload = req.body
    const user = req.user!


    const result = await DoctorService.approvedDoctorDB(payload, user)


    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: " Doctor Email Varified successfully",
        data: {
            result
        },
    });
});

const getAllDoctors = catchAsync(async (req: Request, res: Response) => {
    const { data, meta } = await DoctorService.getAllDoctorsDB(req.query)


    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: " Doctor Retrived successfully",
        data: data,
        meta: meta
        ,
    });
});

export const DoctorController = {
    applyAsDoctor,
    varifyDoctorEmail,
    approveDoctor,
    getAllDoctors
}