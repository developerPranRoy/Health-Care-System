import { z } from "zod";

const PatientRegistrationZodSchema = z.object({
    name: z.string().min(1, { message: "Name is required" }),
    email: z.string().email({ message: "Invalid email address" }),
    password: z.string().min(6, { message: "Password must be at least 6 characters long" })
        .regex(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/, { message: "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character" })
        .regex(/^\S*$/, { message: "Password must not contain spaces" })
        .regex(/^(?!.*(.)\1{2,}).*$/, { message: "Password must not contain more than 2 consecutive identical characters" }),
    patient: z.object({
        contactNumber: z.string().regex(/^\+?[1-9]\d{1,14}$/, { message: "Invalid contact number" }).optional(),

    }).optional()

})
const PatientEmailVarifyZodSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
    otp: z.string().length(6, { message: "OTP must be 6 digits long" }),
})

const LoginZodSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
    password: z.string().min(6, { message: "Password must be at least 6 characters long" })
        .regex(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/, { message: "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character" })
        .regex(/^\S*$/, { message: "Password must not contain spaces" })
        .regex(/^(?!.*(.)\1{2,}).*$/, { message: "Password must not contain more than 2 consecutive identical characters" }),
})


const resetPasswordZodSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
    newPassword: z.string().min(6, { message: "Password must be at least 6 characters long" })
        .regex(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/, { message: "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character" })
        .regex(/^\S*$/, { message: "Password must not contain spaces" })
        .regex(/^(?!.*(.)\1{2,}).*$/, { message: "Password must not contain more than 2 consecutive identical characters" }),
    otp: z.string().length(6, { message: "OTP must be 6 digits long" }),
})

const forgotPasswordZodSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
})



export const UserValidation = {
    PatientRegistrationZodSchema,
    LoginZodSchema,
    resetPasswordZodSchema,
    forgotPasswordZodSchema,
    PatientEmailVarifyZodSchema
}

