import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from 'http-status';
import { AppointmentService } from "./appointment.services";

const bookAppointment = catchAsync(async (req: Request, res: Response) => {
    const payload = req.body
    const user = req.user!

    const result = await AppointmentService.bookAppointmentDB(payload, user)


    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Appointment booked successfully",
        data: result,
    });
});

const cancelAppointment = catchAsync(async (req: Request, res: Response) => {
    const payload = req.body
    const user = req.user!

    const result = await AppointmentService.cancelAppointmentDB(payload)

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Refound successfully",
        data: result,
    });
});


const payAppointment = catchAsync(async (req: Request, res: Response) => {
    const payload = req.body
    const user = req.user!
    const result = await AppointmentService.payAppointmentDB(payload, user)

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Appointment Paid successfully",
        data: result,
    });
});

const bookAppointmentCallback = catchAsync(async (req: Request, res: Response) => {

    const { redirectUrl } = await AppointmentService.bookAppointmentCallbackDb(req.query)

    res.redirect(redirectUrl)
});

export const AppointmentController = {
    bookAppointment,
    bookAppointmentCallback,
    payAppointment,
    cancelAppointment
}