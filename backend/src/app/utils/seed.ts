import { Role } from "../../generated/prisma/enums";
import config from "../config";
import { prisma } from "../lib/prisma";
import bcrypt from "bcrypt";

export const seedSuperadmin = async () => {
    try {
        const superadmin = await prisma.user.findFirst({
            where: {
                role: Role.SUPER_ADMIN,
            },
        });

        if (superadmin) {
            console.log("Superadmin already exists");
            return;
        }

        const password = config.super_admin_password;

        const hashedPassword = await bcrypt.hash(
            password,
            Number(config.bcrypt_salt_rounds)
        );

        const superadminData = {
            name: config.super_admin_name,
            email: config.super_admin_email,
            password: hashedPassword,
            role: Role.SUPER_ADMIN,
            needPasswordChange: false,
            emailVerified: true,
        };

        await prisma.user.create({
            data: superadminData,
        });

        console.log("Super Admin Created");
    } catch (error) {
        console.error("Error occurred while seeding superadmin:", error);
    }
};

export const seedDoctor = async () => {
    try {
        const doctor = await prisma.user.findFirst({
            where: {
                role: Role.DOCTOR,
            },
        });

        if (doctor) {
            console.log("Doctor already exists");
            return;
        }

        const hashedPassword = await bcrypt.hash(
            config.doctor_password,
            Number(config.bcrypt_salt_rounds)
        );

        await prisma.user.create({
            data: {
                name: config.doctor_name,
                email: config.doctor_email,
                password: hashedPassword,
                role: Role.DOCTOR,
                needPasswordChange: false,
                emailVerified: true,

                doctor: {
                    create: {
                        name: config.doctor_name,
                        email: config.doctor_email,
                        specialization: "Medicine",
                        licenseNumber: "BMDC54577",
                        qualification: "MBBS",
                        exprienceYears: 4,
                        additionalFiles: [],
                    },
                },
            },
        });

        console.log("Doctor Created");
    } catch (error) {
        console.error("Error occurred while seeding doctor:", error);
    }
};

export const seedTesterAdmin = async () => {
    try {
        const testerAdmin = await prisma.user.findFirst({
            where: {
                role: Role.ADMIN,
            },
        });

        if (testerAdmin) {
            console.log("Tester Admin already exists");
            return;
        }

        const password = config.tester_admin_password;

        const hashedPassword = await bcrypt.hash(
            password,
            Number(config.bcrypt_salt_rounds)
        );

        const testerAdminData = {
            name: config.tester_admin_name,
            email: config.tester_admin_email,
            password: hashedPassword,
            role: Role.ADMIN,
            needPasswordChange: false,
            emailVerified: true,
        };

        await prisma.user.create({
            data: testerAdminData,
        });

        console.log("Tester Admin Created");
    } catch (error) {
        console.error("Error occurred while seeding tester admin:", error);
    }
};