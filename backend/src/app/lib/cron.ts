import cron from 'node-cron';
import { prisma } from './prisma';
import { DoctorVarificationStatus, Role } from '../../generated/prisma/enums';

export const deleteUnvarifiedDoctors = async () => {
    cron.schedule('0 0 * * *', async () => {
        try {
            const oneHoureAgo = new Date(Date.now() - 60 * 60 * 1000)
            const deleteDoctors = await prisma.user.deleteMany({
                where: {
                    role: Role.DOCTOR,
                    emailVerified: false,
                    createdAt: { lt: oneHoureAgo },
                    doctor: {
                        verificationStatus: DoctorVarificationStatus.PENDING
                    }
                }
            })

            if (deleteDoctors.count > 0) {
                console.log(`Cron: Deleted ${deleteDoctors.count} unvarified email.`);
            }


        } catch (error) {
            console.log("Error to delete unvarified Doctors", error);
        }
        console.log("Cron running :: Doctor");
    });

}