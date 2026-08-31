import { UploadApiResponse } from "cloudinary"
import { prisma } from "../../lib/prisma"
import { cloudinary } from "../../lib/cloudinary"
import bcrypt from "bcryptjs"
import config from "../../config"
import { DoctorVarificationStatus, Role } from "../../../generated/prisma/enums"
import crypto from 'crypto';
import { redisClient } from "../../lib/redis"
import path from "path"
import ejs, { name } from 'ejs';
import { transporter } from "../../lib/nodemailer"
import { IApplyAsDoctorPayload, iDoctorApprovePayload, iVarifyDoctorEmailPayload } from "./doctor.interface"
import { RequestUser } from "../../middleware/checkAuth"
import { iQuery } from "../../interfaces"
import { DoctorWhereInput } from "../../../generated/prisma/models"
import httpStatus from "http-status"
import { AppError } from "../../errors/AppError"



const applyAsDoctorDB = async (
    payload: IApplyAsDoctorPayload, resume: Express.Multer.File,
    additionalFiles: Express.Multer.File[]) => {

    const isUserExist = await prisma.user.findUnique({
        where: {
            id: payload.user.email
        }

    })
    if (isUserExist) {
        throw new AppError(httpStatus.CONFLICT, "A user with this email already exists")
    }

    const resumeUploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
            {
                resource_type: "auto"

            },
            async (error, result) => {
                if (error) {
                    return reject(error)
                }
                if (!result) {
                    return reject(new Error("No result returned from Cloudenary"))
                }
                resolve(result)
            }
        ).end(resume?.buffer)
    });

    const additionalFilesResult = await Promise.all(additionalFiles.map((file) => {
        return new Promise<UploadApiResponse>((resolve, reject) => {
            cloudinary.uploader.upload_stream(
                {
                    resource_type: "auto"
                },

                async (error, result) => {
                    if (error) {
                        return reject(error)
                    }
                    if (!result) {
                        return reject(new Error("No result returned from Cloudenary"))
                    }
                    resolve(result)
                }

            ).end(file?.buffer)

        })

    }))
    const randomPass = Math.random().toString(36).slice(-8)
    const hasspassword = await bcrypt.hash(randomPass, Number(config.bcrypt_salt_rounds))

    const doctorApplication = await prisma.user.create({
        data: {
            ...payload.user,
            password: hasspassword,
            role: Role.DOCTOR,
            needPasswordChange: true,

            doctor: {
                create: {
                    name: payload.user.name,
                    email: payload.user.email,
                    ...payload.doctor,
                    resume: resumeUploadResult.secure_url,
                    resumePublicId: resumeUploadResult.public_id,
                    additionalFiles: additionalFilesResult.map((file) => ({
                        url: file.secure_url,
                        publicId: file.public_id
                    }))
                }

            }

        },
        include: {
            doctor: true
        }

    })

    const expirationSecond = 60 * 60;
    const otpKey = `doctor-aplication-otp:${payload.user.email}`;
    const otpValue = crypto.randomInt(100000, 1000000).toString()

    await redisClient.set(otpKey, otpValue, {
        expiration: {
            type: "EX",
            value: expirationSecond
        }
    })

    const templatePath = path.join(process.cwd(), "src/app/templates/registration.ejs")

    const templateData = {
        name: payload.user.name,
        email: payload.user.email,
        otp: otpValue,
        expirationMinutes: expirationSecond * 60,
    }

    const html = await ejs.renderFile(templatePath, templateData)

    await transporter.sendMail({
        from: config.smtp_user,
        to: payload.user.email,
        subject: "Doctor Application - Email Varification",
        html
    })

    return doctorApplication
}

const varifyDoctorEmailDB = async (payload: iVarifyDoctorEmailPayload) => {
    const otp = payload.otp;
    const email = payload.email.trim().toLocaleLowerCase()

    const existingUser = await prisma.user.findUnique({
        where: {
            email, role: Role.DOCTOR
        }
    })
    if (!existingUser) {
        throw new AppError(httpStatus.NOT_FOUND, "Doctor application not found")
    }
    if (existingUser.emailVerified) {
        throw new AppError(httpStatus.CONFLICT, "Email is already verified")
    }
    const otpKey = `doctor-aplication-otp:${payload.email}`;

    const redisOtp = await redisClient.get(otpKey)

    if (!redisOtp) {
        throw new AppError(httpStatus.BAD_REQUEST, "OTP has expired. Please apply again")
    }

    if (redisOtp !== otp) {
        throw new AppError(httpStatus.BAD_REQUEST, "OTP does not match")
    }

    redisClient.del(otpKey)

    const varifiedUser = await prisma.user.update({
        where: { id: existingUser.id },
        data: { emailVerified: true },
        omit: { password: true },
        include: { doctor: true }
    })

    return varifiedUser





}

const approvedDoctorDB = async (payload: iDoctorApprovePayload, reviewer: RequestUser) => {

    const { doctorId, verificationStatus, rejectionReason } = payload;

    const existingDoctor = await prisma.doctor.findUnique({
        where: {
            id: doctorId
        },
        include: {
            user: true
        }
    })

    if (!existingDoctor) {
        throw new AppError(httpStatus.NOT_FOUND, "Doctor application not found")
    }
    if (!existingDoctor?.isDeleted) {
        throw new AppError(httpStatus.BAD_REQUEST, "Doctor application has been deleted")
    }
    if (existingDoctor.user.emailVerified) {
        throw new AppError(httpStatus.BAD_REQUEST, "Doctor has not verified their email yet")
    }
    if (existingDoctor.verificationStatus !== DoctorVarificationStatus.PENDING) {
        throw new AppError(httpStatus.BAD_REQUEST, `Doctor application has already been ${existingDoctor.verificationStatus.toLowerCase()}`)
    }


    const updatedDoctor = await prisma.doctor.update({
        where: {
            id: doctorId
        },
        data: {
            verificationStatus,
            rejectionReason: verificationStatus === DoctorVarificationStatus.REJECTED ? rejectionReason : null,
            reviewBy: reviewer.userId,
            reviewAt: new Date().toDateString()
        }
    })

    const isApproved = verificationStatus === DoctorVarificationStatus.APPROVED

    const templatePath = path.join(
        process.cwd(), `src/app/templates/${isApproved
            ? "doctor-application-approved.ejs"
            : "doctor-application-rejected.ejs"
        }`
    )

    const templateData = {
        name: updatedDoctor.name,
        reason: updatedDoctor.rejectionReason
    }

    const html = await ejs.renderFile(templatePath, templateData)

    await transporter.sendMail({
        from: config.smtp_user,
        to: updatedDoctor.email,
        subject: isApproved ? "Your Doctor application has been approved" : "Your application has been Rejected",
        html
    })
    return updatedDoctor

}


const getAllDoctorsDB = async (query: iQuery) => {
    const limit = query.limit ? Number(query.limit) : 10;
    const page = query.page ? Number(query.page) : 1
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ? query.sortBy : "createdAt"
    const sortOrder = query.sortOeder ? query.sortOeder : "desc"

    const andConditions: DoctorWhereInput[] = []
    if (query.searchTerm) {
        andConditions.push({
            OR: [
                { name: { contains: query.searchTerm, mode: "insensitive" } },
                { email: { contains: query.searchTerm, mode: "insensitive" } },
                { specialization: { contains: query.searchTerm, mode: "insensitive" } },
                { licenseNumber: { contains: query.searchTerm, mode: "insensitive" } },
            ]
        })
    }

    if (query.email) {
        andConditions.push({
            email: { contains: query.email, mode: "insensitive" }
        })
    }
    if (query.licenseNumber) {
        andConditions.push({
            licenseNumber: { contains: query.licenseNumber, mode: "insensitive" }
        })
    }
    if (query.specialization) {
        andConditions.push({
            specialization: { contains: query.specialization, mode: "insensitive" }
        })
    }
    if (query.verificationStatus) {
        andConditions.push({
            verificationStatus: query.verificationStatus as DoctorVarificationStatus
        })
    }
    andConditions.push({ isDeleted: false })

    const allDocstors = await prisma.doctor.findMany({
        where: {
            AND: andConditions.length > 0 ? andConditions : undefined
        },
        take: limit,
        skip: skip,
        orderBy: {
            [sortBy]: sortOrder
        },
        include: {
            user: {
                omit: { password: true }
            },
        },
    })

    const totalDoctorsCount = await prisma.doctor.count({
        where: { AND: andConditions }
    })


    return {
        data: allDocstors,
        meta: {
            page: page,
            limit: limit,
            total: totalDoctorsCount,
            totalPages: Math.ceil(totalDoctorsCount / limit)
        }
    }
}


export const DoctorService = {
    applyAsDoctorDB,
    varifyDoctorEmailDB,
    approvedDoctorDB,
    getAllDoctorsDB
}