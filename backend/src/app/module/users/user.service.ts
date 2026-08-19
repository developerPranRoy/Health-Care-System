import { tr } from "zod/v4/locales";
import { cloudinary } from "../../lib/cloudinary"
import { prisma } from "../../lib/prisma";



const uploadImageProfileDB = async (
    buffer: Buffer,
    userId: string
) => {
    const existingImage = await prisma.user.findUnique({
        where: {
            id: userId
        },
        select: {
            imagePublicId: true,
            imageUrl: true
        }
    })
    

    const result = await new Promise<{
        secure_url: string; public_id: string;
    }>((resolve, reject) => {
        cloudinary.uploader
            .upload_stream(
                {
                    resource_type: "auto",
                },
                (error, result) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    if (!result?.secure_url || !result?.public_id) {
                        reject(new Error("Cloudinary upload failed"));
                        return;
                    }

                    resolve({
                        secure_url: result.secure_url,
                        public_id: result.public_id,
                    });
                }
            )
            .end(buffer);
    });

    const updatedUser = await prisma.user.update({
        where: {
            id: userId,
        },
        data: {
            imageUrl: result.secure_url,
            imagePublicId: result.public_id,
        },
        omit: {
            password: true,
        },
    });

    if (existingImage?.imagePublicId && existingImage.imageUrl) {
        try {
            cloudinary.uploader.destroy(
                existingImage.imagePublicId,
                {
                    resource_type: "image"
                }
            )

        } catch (error) {
            console.error(
                "Failed to delete previous profile image:",
                error,
            );
        }

    }

    return updatedUser;
};

export const UserServices = {
    uploadImageProfileDB
}