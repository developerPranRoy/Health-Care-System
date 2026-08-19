import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middleware/checkAuth";
import { UserController } from "./user.controller";
import { upload } from "../../lib/multer";

const router = Router();

router.patch("/profile-image",
    upload.single("profileImage"), auth(Role.ADMIN, Role.DOCTOR, Role.PATIENT, Role.SUPER_ADMIN), UserController.uploadImageProfile);

export const UserRoutes = router;
