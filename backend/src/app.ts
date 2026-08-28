import cookieParser from "cookie-parser";
import cors from "cors";
import express, { NextFunction, type Application, type Request, type Response } from "express";
import httpStatus from "http-status";
import config from "./app/config";
import { globalErrorHandler } from "./app/middleware/globalErrorHandler";
import { notFound } from "./app/middleware/notFound";
import { AuthRoutes } from "./app/module/auth/auth.route";
import crypto from "crypto";
import { UserRoutes } from "./app/module/users/user.routes";
import { getBkashToken } from "./app/lib/bkash";
import { AppointmentRoutes } from "./app/module/apointment/apointment.route";
import { DoctorRoutes } from "./app/module/doctors/doctor.routes";

const app: Application = express();

app.use(
	cors({
		origin: config.frontend_url,
		credentials: true,
	}),
);

// Enable URL-encoded form data parsing
app.use(express.urlencoded({ extended: true }));

// Middleware to parse JSON bodies
app.use(express.json());
app.use(cookieParser());

app.use("/api/v1/auth", AuthRoutes);
app.use("/api/v1/user", UserRoutes);
app.use("/api/v1/appointment", AppointmentRoutes);
app.use("/api/v1/doctors", DoctorRoutes);


// Basic route
app.get("/", async (req: Request, res: Response) => {
	res.status(httpStatus.OK).json({
		success: true,
		message: "Welcome to PH Healthcare System Backend",
	});
});

app.get("/test", async (req: Request, res: Response, next: NextFunction) => {
	try {

		// const otp = crypto.randomInt(100000, 999999).toString();
		const grantToken = await getBkashToken()
		// console.log(grantToken);

		res.status(httpStatus.OK).json({
			success: true,
			message: "Test route executed successfully",
			data: null
			,
		});
		// next()
	} catch (error) {
		console.error("Error in test route:", error);
		res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
			success: false,
			message: "An error occurred in the test route",
			error: error instanceof Error ? error.message : String(error),
		});
		next(error);

	}

});

app.use(globalErrorHandler);
app.use(notFound);

export default app;
