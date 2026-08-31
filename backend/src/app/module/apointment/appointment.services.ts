import config from "../../config"
import { getBkashToken } from "../../lib/bkash"
import { prisma } from "../../lib/prisma"
import { AppointmentStatus, PaymentStatus } from "../../../generated/prisma/enums"
import { RequestUser } from "../../middleware/checkAuth"
import httpStatus from "http-status"
import { AppError } from "../../errors/AppError"

const bookAppointmentDB = async (payload: any, user: RequestUser) => {

    const transactionResult = await prisma.$transaction(async (tx) => {

        const bkashIdToken = await getBkashToken()
        if (!bkashIdToken) {
            throw new AppError(httpStatus.SERVICE_UNAVAILABLE, "bKash service unavailable. Could not obtain access token.")
        }

        const appointment = await tx.appointment.create({
            data: {
                status: AppointmentStatus.PENDING
            }
        })

        const bkashCreatePaymentResponse = await fetch(`${config.bkash_base_url}/tokenized/checkout/create`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                Authorization: bkashIdToken,
                "X-App-Key": config.bkash_app_key

            },
            body: JSON.stringify({
                agreementID: 'TokenizedMerchant01L3IKB6H1565072174986',
                mode: "0011",
                payerReference: user.email,
                callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`,
                merchantAssociationInfo: "MI05MID54RF09123456One",
                amount: "200",
                currency: "BDT",
                intent: "sale",
                merchantInvoiceNumber: appointment.id
            })
        })

        const bkashCreatePayment = await bkashCreatePaymentResponse.json()
        await tx.payment.create({
            data: {
                merchantInvoiceNumber: bkashCreatePayment.merchantInvoiceNumber,
                appointmentID: appointment.id,
                amount: "200",
                gatewayResponse: bkashCreatePayment,
                bkashPaymentID: bkashCreatePayment.paymentID,
                payerReference: user.email,
            }
        })
        console.log(bkashCreatePayment.bkashURL);
        return { paymentUrl: bkashCreatePayment.bkashURL }
    })
    return transactionResult
}


const payAppointmentDB = async (payload: any, user: RequestUser) => {
    const appointmentID = payload.appointmentID

    const existingAppointment = await prisma.appointment.findUnique({
        where: {
            id: appointmentID
        }
    })

    if (!existingAppointment) {
        throw new AppError(httpStatus.NOT_FOUND, "Appointment does not exist")
    }

    if (existingAppointment.status !== "PENDING") {
        throw new AppError(httpStatus.BAD_REQUEST, "Appointment is not in a pending state")
    }


    const bkashIdToken = await getBkashToken()
    if (!bkashIdToken) {
        throw new AppError(httpStatus.SERVICE_UNAVAILABLE, "bKash service unavailable. Could not obtain access token.")
    }

    const bkashCreatePaymentResponse = await fetch(`${config.bkash_base_url}/tokenized/checkout/create`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: bkashIdToken,
            "X-App-Key": config.bkash_app_key

        },
        body: JSON.stringify({
            agreementID: 'TokenizedMerchant01L3IKB6H1565072174986',
            mode: "0011",
            payerReference: user.email,
            callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`,
            merchantAssociationInfo: "MI05MID54RF09123456One",
            amount: "200",
            currency: "BDT",
            intent: "sale",
            merchantInvoiceNumber: existingAppointment.id
        })
    })

    const bkashCreatePayment = await bkashCreatePaymentResponse.json()

    await prisma.payment.update({
        where: {
            appointmentID: existingAppointment.id
        },
        data: {
            merchantInvoiceNumber: bkashCreatePayment.merchantInvoiceNumber,
            gatewayResponse: bkashCreatePayment,
            bkashPaymentID: bkashCreatePayment.paymentID,
        }
    })

    return { paymentUrl: bkashCreatePayment.bkashURL }
}

const cancelAppointmentDB = async (payload: any) => {
    const transaction = await prisma.$transaction(async (tx) => {
        const appointmentID = payload.appointmentID

        const existingAppointment = await tx.appointment.findUnique({
            where: {
                id: appointmentID
            }, include: {
                payment: true
            }
        })

        if (!existingAppointment) {
            throw new AppError(httpStatus.NOT_FOUND, "Appointment does not exist")
        }

        if (existingAppointment.status === "ONGOING" || existingAppointment.status === "COMPLETED") {
            throw new AppError(httpStatus.BAD_REQUEST, "Cannot cancel an ongoing or completed appointment")
        }

        if (existingAppointment.status === "CANCELLED") {
            throw new AppError(httpStatus.BAD_REQUEST, "Appointment is already cancelled")
        }
        const updatedAppointment = await tx.appointment.update({
            where: {
                id: existingAppointment.id
            },
            data: {
                status: "CANCELLED"
            }
        })

        const bkashIdToken = await getBkashToken()
        if (!bkashIdToken) {
            throw new AppError(httpStatus.SERVICE_UNAVAILABLE, "bKash service unavailable. Could not obtain access token.")
        }


        const bkashRefoundPaymentResponse = await fetch(`${config.bkash_base_url}/tokenized/checkout/payment/refund`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                Authorization: bkashIdToken,
                "X-App-Key": config.bkash_app_key

            },
            body: JSON.stringify({
                paymentID: existingAppointment.payment?.bkashPaymentID,
                trxID: existingAppointment.payment?.bkashTrxID,
                amount: existingAppointment.payment?.amount.toString(),
                sku: "test",
                reason: "Patient Canceled Appointment",

            })
        })

        const bkashRefoundPayment = await bkashRefoundPaymentResponse.json()
        console.log(bkashRefoundPayment);

        const updatedPayment = await tx.payment.update({
            where: {
                appointmentID: existingAppointment.id
            }, data: {
                refundTrxID: bkashRefoundPayment.refundTrxID,
                refoundAt: bkashRefoundPayment.completedTime,
                refoundAmount: bkashRefoundPayment.amount,
                refoundReason: "bkashRefoundPayment.reason",
                status: PaymentStatus.REFUNDED,

                gatewayResponse: bkashRefoundPayment

            }
        })

        return {
            appointment: updatedAppointment,
            payment: updatedPayment
        }

    })
    return transaction
}


const bookAppointmentCallbackDb = async (query: Record<string, any>) => {
    const transaction = await prisma.$transaction(async (tx) => {
        const paymentID = await query.paymentID

        if (!paymentID) {
            throw new AppError(httpStatus.BAD_REQUEST, "Payment ID is missing")
        }
        const status = query.status
        if (!status) {
            throw new AppError(httpStatus.BAD_REQUEST, "Payment status is missing")
        }

        const bkashIdToken = await getBkashToken();
        if (!bkashIdToken) {
            throw new AppError(httpStatus.SERVICE_UNAVAILABLE, "bKash service unavailable. Could not obtain access token.")
        }
        const executedPaymentResponse = await fetch(`${config.bkash_base_url}/tokenized/checkout/execute`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                Authorization: bkashIdToken,
                "X-App-Key": config.bkash_app_key
            },
            body: JSON.stringify({
                paymentID: paymentID
            })
        })

        const executedPaymentResult = await executedPaymentResponse.json()

        if (status === "success") {
            await tx.appointment.update({
                where: {
                    id: executedPaymentResult.merchantInvoiceNumber,
                },
                data: {
                    status: AppointmentStatus.CONFIRMED
                }
            })

            await tx.payment.update({
                where: {
                    appointmentID: executedPaymentResult.merchantInvoiceNumber
                },
                data: {
                    status: PaymentStatus.PAID,
                    bkashTrxID: executedPaymentResult.trxID,
                    paidAt: executedPaymentResult.paymentExecuteTime,
                    gatewayResponse: executedPaymentResult,
                }
            })
            return {
                redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=success`
            }
        }
        else if (status === "failure") {

            await tx.payment.update({
                where: {
                    bkashPaymentID: paymentID
                },
                data: {
                    status: PaymentStatus.FAILED,
                    gatewayResponse: executedPaymentResult,
                }
            })

            return {
                redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=failure`
            }
        }
        else if (status === "cancel") {

            await tx.payment.update({
                where: {
                    bkashPaymentID: paymentID
                },
                data: {
                    status: PaymentStatus.CANCELED,
                    gatewayResponse: executedPaymentResult,
                }
            })
            return {
                redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=cancel`
            }
        } else {
            return {

                redirectUrl: `${config.frontend_url}/dashboard/my-appointments?error=payment-failed`
            }
        }

    })
    return transaction
}

export const AppointmentService = {
    bookAppointmentDB,
    bookAppointmentCallbackDb,
    payAppointmentDB,
    cancelAppointmentDB

}