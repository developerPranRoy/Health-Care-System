import { int } from "zod/v4";
import type { Role } from "../../../generated/prisma/browser";

export interface ILoginUserPayload {
	email: string;
	password: string;
}

export interface IRegisterPatientPayload {
	name: string;
	email: string;
	password: string;
	patient: {
		contactNumber: string
	}
}
export interface iVarifyEmailPayload {
	email: string,
	otp: string
}

export interface IRequestUser {
	userId: string;
	email: string;
	name: string;
	role: Role;
}

export interface IGoogleLoginPayload {
	idToken: string;
}

export interface iForgotPasswordPayload {
	email: string;
}

export interface iResetPasswordPayload {
	email: string;
	otp: string;
	newPassword: string;
}