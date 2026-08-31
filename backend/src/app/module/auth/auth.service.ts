import bcrypt from "bcryptjs";
import type { JwtPayload, SignOptions } from "jsonwebtoken";
import { AuthProvider, Role, UserStatus } from "../../../generated/prisma/enums";
import config from "../../config";
import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { jwtUtils } from "../../utils/jwt";
import type {
  iForgotPasswordPayload,
  IGoogleLoginPayload,
  ILoginUserPayload,
  IRegisterPatientPayload,
  IRequestUser,
  iResetPasswordPayload,
  iVarifyEmailPayload,
} from "./auth.interface";
import { googleClient } from "../../lib/googleAuth";
import crypto from "crypto";
import { redisClient } from "../../lib/redis";
import { transporter } from "../../lib/nodemailer";
import ejs from 'ejs';
import httpStatus from "http-status";
import path from "path";

const registerPatient = async (payload: IRegisterPatientPayload) => {
  const { name, password, patient: patientData } = payload;
  const email = payload.email.trim().toLowerCase();

  const isUserExists = await prisma.user.findUnique({
    where: { email },
  });

  if (isUserExists) {
    throw new AppError(httpStatus.CONFLICT, "User with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, 8);

  const otp = crypto.randomInt(100000, 1000000).toString()
  const otpKey = `patient-registration-otp:${email}`
  const expirationTime = 5 * 60

  await redisClient.set(otpKey, otp, {
    expiration: {
      type: "EX",
      value: expirationTime
    }
  })

  const patientRegistrationKey = `patient-ragistration-data:${email}`
  const redisUserDataPayload = {
    name,
    email,
    password: hashedPassword,
    patient: patientData
  }
  await redisClient.set(patientRegistrationKey, JSON.stringify(redisUserDataPayload), {
    expiration: {
      type: "EX",
      value: expirationTime
    }
  })

  const templatePath = path.join(process.cwd(), "src/app/templates/registration.ejs")

  const templateData = {
    name,
    otp,
    expirationTime
  }
  const html = await ejs.renderFile(templatePath, templateData)
  await transporter.sendMail({
    from: config.smtp_user,
    to: email,
    subject: "Email Varificattion",
    html,
  });

};


const varifyPatientEmail = async (payload: iVarifyEmailPayload) => {
  const otp = payload.otp.trim()
  const email = payload.email.trim().toLowerCase()
  const existingUser = await prisma.user.findUnique({
    where: {
      email
    }
  })
  if (existingUser) {
    if (existingUser.emailVerified) {
      throw new AppError(httpStatus.CONFLICT, "Email already verified");
    }

    if (existingUser.status === UserStatus.BLOCKED) {
      throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked. Please contact support.");
    }

    if (
      existingUser.isDeleted ||
      existingUser.status === UserStatus.DELETED
    ) {
      throw new AppError(httpStatus.FORBIDDEN, "This account has been deleted.");
    }
  }

  const otpKey = `patient-registration-otp:${email}`

  const redisOTP = await redisClient.get(otpKey)
  if (redisOTP !== otp) {
    throw new AppError(httpStatus.BAD_REQUEST, "OTP does not match");
  }
  await redisClient.del(otpKey)


  const patientRegistrationKey = `patient-ragistration-data:${email}`
  const redisPtientData = await redisClient.get(patientRegistrationKey)

  if (!redisPtientData) {
    throw new AppError(httpStatus.NOT_FOUND, "Registration data not found. Please register again.");
  }

  const patientPayload: IRegisterPatientPayload = JSON.parse(redisPtientData)

  const createdUser = await prisma.user.create({
    data: {
      name: patientPayload.name,
      email: patientPayload.email,
      password: patientPayload.password,
      role: Role.PATIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      patient: {
        create: {
          name: patientPayload.name, email: patientPayload.email,
          contactNumber: patientPayload?.patient?.contactNumber
        },

      },
    },
    omit: { password: true },
    include: { patient: true },
  });

  const { patient, ...user } = createdUser;
  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  await redisClient.del(patientRegistrationKey);

  const templatePath = path.join(process.cwd(), "src/app/templates/welcome-email.ejs")
  const templateData = {
    name: createdUser.name,
  }
  const html = await ejs.renderFile(templatePath, templateData)
  await transporter.sendMail({
    from: config.smtp_user,
    to: email,
    subject: "Welcome to PH HealthCare System",
    html,
  });

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    user,
    patient,
    accessToken,
    refreshToken,
  };

}

const loginUser = async (payload: ILoginUserPayload) => {
  const { password } = payload;
  const email = payload.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  if (user.status === UserStatus.BLOCKED) {
    throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked. Please contact support.");
  }

  if (user.isDeleted || user.status === UserStatus.DELETED) {
    throw new AppError(httpStatus.FORBIDDEN, "This account has been deleted.");
  }

  const isPasswordMatched = await bcrypt.compare(password, user.password as string);

  if (!isPasswordMatched) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid credentials");
  }

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    accessToken,
    refreshToken,
  };
};

const getMe = async (user: IRequestUser) => {
  const isUserExists = await prisma.user.findUnique({
    where: {
      id: user.userId,
    },
    include: {
      patient: true,
    },
    omit: {
      password: true,
    },
  });

  if (!isUserExists) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  return isUserExists;
};

const refreshToken = async (token: string) => {
  const verifiedRefreshToken = jwtUtils.verifyToken(
    token,
    config.jwt_refresh_secret,
  );

  if (!verifiedRefreshToken.success || !verifiedRefreshToken.data) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      config.node_env === "development"
        ? (verifiedRefreshToken.error ?? "Invalid refresh token")
        : "Invalid refresh token",
    );
  }

  const data = verifiedRefreshToken.data as JwtPayload;

  const user = await prisma.user.findUnique({
    where: { id: data.userId },
  });

  if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User is inactive or not found");
  }

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    accessToken,
    refreshToken,
  };
};
const googleLoginDB = async (payload: IGoogleLoginPayload) => {
  try {
    // =====================================================
    // 1. Verify Google ID Token
    // =====================================================

    const ticket = await googleClient.verifyIdToken({
      idToken: payload.idToken,
      audience: config.google_client_id,
    });

    const googlePayload = ticket.getPayload();

    if (!googlePayload) {
      throw new AppError(httpStatus.UNAUTHORIZED, "Invalid Google token");
    }

    const {
      email,
      sub: googleId,
      name,
      email_verified,
    } = googlePayload;

    if (!email || !googleId) {
      throw new AppError(httpStatus.UNAUTHORIZED, "Invalid Google token");
    }

    if (!email_verified) {
      throw new AppError(httpStatus.UNAUTHORIZED, "Google email is not verified");
    }

    const normalizedEmail = email.trim().toLowerCase();

    // =====================================================
    // 2. Find Existing User
    // =====================================================

    let user = await prisma.user.findUnique({
      where: {
        email: normalizedEmail,
      },
      include: {
        patient: true,
      },
    });

    let isNewUser = false;

    // =====================================================
    // 3. Create New Google User
    // =====================================================

    if (!user) {
      isNewUser = true;

      user = await prisma.user.create({
        data: {
          name: name || "Google User",
          email: normalizedEmail,
          password: "",

          role: Role.PATIENT,
          status: UserStatus.ACTIVE,

          authProvider: AuthProvider.GOOGLE,
          googleId,

          emailVerified: true,

          patient: {
            create: {
              name: name || "Google User",
              email: normalizedEmail,
            },
          },
        },

        include: {
          patient: true,
        },
      });
    }

    // =====================================================
    // 4. Existing User Validation
    // =====================================================

    else {
      // Only patient can login through this endpoint
      if (user.role !== Role.PATIENT) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          "This account is not a patient account",
        );
      }

      // Check account status
      if (user.status !== UserStatus.ACTIVE) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          "Your account is not active",
        );
      }

      // ===================================================
      // 5. Existing Google Account
      // ===================================================

      if (user.authProvider === AuthProvider.GOOGLE) {
        if (user.googleId !== googleId) {
          throw new AppError(
            httpStatus.CONFLICT,
            "This email is already linked to another Google account",
          );
        }
      }

      // ===================================================
      // 6. Existing Credentials Account
      // ===================================================

      else if (
        user.authProvider === AuthProvider.CREDENTIALS
      ) {
        // Credentials account must already be verified
        if (!user.emailVerified) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            "Please verify your email before using Google login",
          );
        }

        // Link Google account
        user = await prisma.user.update({
          where: {
            id: user.id,
          },

          data: {
            googleId,
            authProvider: AuthProvider.GOOGLE,
          },

          include: {
            patient: true,
          },
        });

        // Since this is account linking, send welcome email
        // only if you want to notify the user.
        const templatePath = path.join(
          process.cwd(),
          "src/app/templates/welcome-email.ejs",
        );

        const html = await ejs.renderFile(
          templatePath,
          {
            name: user.name,
          },
        );

        await transporter.sendMail({
          from: config.smtp_user,
          to: user.email,
          subject: "Welcome to PH Healthcare 🎉",
          html,
        });
      }

      // ===================================================
      // 7. Unsupported Auth Provider
      // ===================================================

      else {
        throw new AppError(
          httpStatus.BAD_REQUEST,
          "Unsupported authentication provider",
        );
      }
    }

    // =====================================================
    // 8. Send Welcome Email For New Google User
    // =====================================================

    if (isNewUser) {
      const templatePath = path.join(
        process.cwd(),
        "src/app/templates/welcome-email.ejs",
      );

      const html = await ejs.renderFile(
        templatePath,
        {
          name: user.name,
        },
      );

      await transporter.sendMail({
        from: config.smtp_user,
        to: user.email,
        subject: "Welcome to PH Healthcare 🎉",
        html,
      });
    }

    // =====================================================
    // 9. JWT Payload
    // =====================================================

    const jwtPayload = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      authProvider: user.authProvider,
      googleId: user.googleId,
    };

    // =====================================================
    // 10. Access Token
    // =====================================================

    const accessToken = jwtUtils.createToken(
      jwtPayload,
      config.jwt_access_secret,
      config.jwt_access_expires_in as SignOptions,
    );

    // =====================================================
    // 11. Refresh Token
    // =====================================================

    const refreshToken = jwtUtils.createToken(
      jwtPayload,
      config.jwt_refresh_secret,
      config.jwt_refresh_expires_in as SignOptions,
    );

    // =====================================================
    // 12. Return
    // =====================================================

    return {
      accessToken,
      refreshToken,
    };
  } catch (error) {
    console.log("Google Login Error:", error);

    throw error;
  }
};

const forgotPasswordDB = async (payload: iForgotPasswordPayload) => {
  const normalizedEmail = payload.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },

  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  if (user.status === UserStatus.BLOCKED) {
    throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked. Please contact support.");
  }

  if (user.emailVerified === false) {
    throw new AppError(httpStatus.FORBIDDEN, "Email is not verified");
  }

  if (user.isDeleted || user.status === UserStatus.DELETED) {
    throw new AppError(httpStatus.FORBIDDEN, "This account has been deleted.");
  }

  if (user.authProvider !== AuthProvider.CREDENTIALS) {
    throw new AppError(httpStatus.BAD_REQUEST, "Password reset is not available for this account");
  }

  // Generate OTP and send email logic goes here
  const otp = crypto.randomInt(100000, 999999).toString();
  const key = `forgot-password-otp:${user.email}`;

  await redisClient.set(key, otp, {
    expiration: {
      type: "EX",
      value: 300,
    }

  });

  const templatePath = path.join(process.cwd(), "src/app/templates/forgot-password.ejs")

  const html = await ejs.renderFile(templatePath, {
    otp
  })

  await transporter.sendMail({
    from: config.smtp_user,
    to: user.email,
    subject: "Password Reset OTP",
    html
  });

  return {
    message: "Password reset OTP sent successfully",
  };

}
const resetPasswordDB = async (payload: iResetPasswordPayload) => {
  const { email, newPassword, otp } = payload;

  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  if (user.status === UserStatus.BLOCKED) {
    throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked. Please contact support.");
  }

  if (user.emailVerified === false) {
    throw new AppError(httpStatus.FORBIDDEN, "Email is not verified");
  }

  if (user.isDeleted || user.status === UserStatus.DELETED) {
    throw new AppError(httpStatus.FORBIDDEN, "This account has been deleted.");
  }

  if (user.authProvider !== AuthProvider.CREDENTIALS) {
    throw new AppError(httpStatus.BAD_REQUEST, "Password reset is not available for this account");
  }

  const key = `forgot-password-otp:${normalizedEmail}`;

  const redisOtp = await redisClient.get(key);

  if (!redisOtp) {
    throw new AppError(httpStatus.BAD_REQUEST, "OTP expired or not found");
  }

  if (redisOtp !== otp) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid OTP");
  }

  const isSamePassword = await bcrypt.compare(
    newPassword,
    user.password as string
  );

  if (isSamePassword) {
    throw new AppError(httpStatus.BAD_REQUEST, "New password cannot be the same as the old password");
  }

  const hashedPassword = await bcrypt.hash(
    newPassword,
    Number(config.bcrypt_salt_rounds)
  );

  await prisma.user.update({
    where: {
      email: normalizedEmail,
    },
    data: {
      password: hashedPassword,
    },
  });

  // Delete OTP after successful password reset
  await redisClient.del(key);

  // Password reset confirmation email
  const templatePath = path.join(
    process.cwd(),
    "src/app/templates/reset-password.ejs"
  );

  const html = await ejs.renderFile(templatePath);

  await transporter.sendMail({
    from: config.smtp_user,
    to: user.email,
    subject: "Password Reset Successful",
    html,
  });

  return {
    message: "Password reset successfully",
  };
};

export const AuthService = {
  registerPatient,
  loginUser,
  getMe,
  refreshToken,
  googleLoginDB,
  forgotPasswordDB,
  resetPasswordDB,
  varifyPatientEmail
};
