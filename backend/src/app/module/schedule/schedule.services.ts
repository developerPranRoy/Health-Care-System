import { prisma } from "../../lib/prisma"
import { RequestUser } from "../../middleware/checkAuth"
import { iCreateSchesdulePayload as iCreateSchedulePayload } from "./schedule.interface"


const createScheduleDB = async (payload: iCreateSchedulePayload, user: RequestUser) => {
    const doctor = await prisma.doctor.findUnique({
        where: {
            userId: user.userId
        }
    })

}

export const ScheduleService = {
    createScheduleDB,

}
