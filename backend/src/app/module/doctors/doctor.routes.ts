

import { Router } from "express";
import { DoctorController } from "./doctors.controller";
import { upload } from "../../lib/multer";
import { auth } from "../../middleware/checkAuth";
import { Role } from "../../../generated/prisma/enums";

const router = Router();

router.post("/apply-as-doctor/varify-email", DoctorController.varifyDoctorEmail)

router.get("/all-doctors", auth(Role.ADMIN, Role.SUPER_ADMIN), DoctorController.getAllDoctors)

router.post("/approved-doctor", auth(Role.ADMIN, Role.SUPER_ADMIN), DoctorController.approveDoctor)

router.post("/apply", upload.fields([
    {
        name: "resume",
        maxCount: 2
    },
    {
        name: "additionalFiles",
        maxCount: 10
    }
]),
    DoctorController.applyAsDoctor);



export const DoctorRoutes = router;
