import { z } from "zod";

export const applyAsDoctorValidationZodSchema = z.object({
  user: z.object({
    name: z.string().min(2, "Name is required"),
    email: z.string().email("Invalid email"),
  }),

  doctor: z.object({
    specialization: z.string().min(2, "Specialization is required"),
    licenseNumber: z.string().min(2, "License number is required"),
    qualification: z.string().min(2, "Qualification is required"),

    exprienceYears: z.coerce.number().min(0),

    bio: z.string().optional(),

    consultationFee: z.coerce.number().positive().optional(),

    contactNumber: z.string().optional(),
  }),
});