import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middleware/checkAuth";
import { AuthController } from "./auth.controller";
import { validate } from "uuid";
import { validateRequest } from "../../middleware/validateRequest";
import { UserValidation } from "./auth.validation";

const router = Router();

router.post("/register", validateRequest(UserValidation.PatientRegistrationZodSchema)
	, AuthController.registerPatient);

router.post("/varify-email", validateRequest(UserValidation.PatientEmailVarifyZodSchema)
	, AuthController.varifyPatientEmail);

router.post("/login", validateRequest(UserValidation.LoginZodSchema), AuthController.loginUser);

router.get("/me", auth(Role.ADMIN, Role.DOCTOR, Role.PATIENT, Role.SUPER_ADMIN),
	AuthController.getMe,
);
router.post("/refresh-token", AuthController.refreshToken);
router.post("/google", AuthController.googleLogin);
router.post("/forgot-password", validateRequest(UserValidation.forgotPasswordZodSchema), AuthController.forgotPassword);
router.post("/reset-password", validateRequest(UserValidation.resetPasswordZodSchema), AuthController.resetPassword);
export const AuthRoutes = router;
