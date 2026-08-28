import { DoctorVarificationStatus } from "../../../generated/prisma/enums";

export interface IApplyAsDoctorPayload {
    user: {
        name: string;
        email: string;
    };

    doctor: {
        address?: string;
        specialization: string;
        licenseNumber: string;
        qualification: string;
        exprienceYears: number;
        bio?: string;
        consultationFee?: number;
        contactNumber?: string;
    };
}

export interface iVarifyDoctorEmailPayload {
    email: string;
    otp: string;
}


export interface iDoctorApprovePayload {
    doctorId: string;
    verificationStatus: DoctorVarificationStatus;
    rejectionReason: string
}

