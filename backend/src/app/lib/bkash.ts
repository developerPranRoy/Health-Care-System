import config from "../config"
import { redisClient } from "./redis";
import { AppError } from "../errors/AppError";
import httpStatus from "http-status";

export const getBkashToken = async () => {
    try {
        const idTokenKey = "bkash:idToken";
        const refreshTokenKey = "bkash:refreshToken";

        const [
            bkashIdToken,
            bkashIdTokenTTL,
            bkashRefreshToken,
            bkashRefreshTokenTTL
        ] = await Promise.all([
            redisClient.get(idTokenKey),
            redisClient.ttl(idTokenKey),
            redisClient.get(refreshTokenKey),
            redisClient.ttl(refreshTokenKey)
        ]);

        // console.log({
        //     bkashIdToken,
        //     bkashIdTokenTTL,
        //     bkashRefreshToken,
        //     bkashRefreshTokenTTL
        // });

        const TEN_MINUTES = 60 * 10;

        /*
        =====================================
        1. Refresh token expires in <= 10 min
        Generate completely new tokens
        =====================================
        */

        if (
            bkashRefreshToken &&
            bkashRefreshTokenTTL > 0 &&
            bkashRefreshTokenTTL <= TEN_MINUTES
        ) {
            console.log("Refresh token is about to expire. Generating new tokens...");

            const response = await fetch(
                `${config.bkash_base_url}/tokenized/checkout/token/grant`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json",
                        username: config.bkash_user_name,
                        password: config.bkash_password
                    },
                    body: JSON.stringify({
                        app_key: config.bkash_app_key,
                        app_secret: config.bkash_app_secret
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new AppError(
                    httpStatus.BAD_GATEWAY,
                    `bKash Grant token failed: ${JSON.stringify(result)}`
                );
            }

            // Save new ID Token
            await redisClient.set(
                idTokenKey,
                result.id_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60
                    }
                }
            );

            // Save new Refresh Token
            await redisClient.set(
                refreshTokenKey,
                result.refresh_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60 * 24 * 28
                    }
                }
            );

            return result.id_token;
        }

        /*
        =====================================
        2. ID token expires in <= 10 min
        Refresh using refresh token
        =====================================
        */

        if (
            bkashIdToken &&
            bkashIdTokenTTL > 0 &&
            bkashIdTokenTTL <= TEN_MINUTES &&
            bkashRefreshToken &&
            bkashRefreshTokenTTL > 0
        ) {
            console.log("ID token is about to expire. Refreshing...");

            const refreshResponse = await fetch(
                `${config.bkash_base_url}/tokenized/checkout/token/refresh`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json",
                        username: config.bkash_user_name,
                        password: config.bkash_password
                    },
                    body: JSON.stringify({
                        app_key: config.bkash_app_key,
                        app_secret: config.bkash_app_secret,
                        refresh_token: bkashRefreshToken
                    })
                }
            );

            const result = await refreshResponse.json();

            if (!refreshResponse.ok) {
                throw new AppError(
                    httpStatus.BAD_GATEWAY,
                    `bKash Refresh token failed: ${JSON.stringify(result)}`
                );
            }

            // New ID Token
            await redisClient.set(
                idTokenKey,
                result.id_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60
                    }
                }
            );

            /*
            Some APIs may also return a new refresh token.
            If returned, update it.
            */

            if (result.refresh_token) {
                await redisClient.set(
                    refreshTokenKey,
                    result.refresh_token,
                    {
                        expiration: {
                            type: "EX",
                            value: 60 * 60 * 24 * 28
                        }
                    }
                );
            }

            return result.id_token;
        }

        /*
        =====================================
        3. ID token is still valid
        =====================================
        */

        if (
            bkashIdToken &&
            bkashIdTokenTTL > TEN_MINUTES
        ) {
            console.log("Using existing ID token");

            return bkashIdToken;
        }

        /*
        =====================================
        4. No token / token expired
        Generate new tokens
        =====================================
        */

        console.log("No valid token found. Generating new tokens...");

        const response = await fetch(
            `${config.bkash_base_url}/tokenized/checkout/token/grant`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    username: config.bkash_user_name,
                    password: config.bkash_password
                },
                body: JSON.stringify({
                    app_key: config.bkash_app_key,
                    app_secret: config.bkash_app_secret
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new AppError(
                httpStatus.BAD_GATEWAY,
                `bKash Grant token failed: ${JSON.stringify(result)}`
            );
        }

        await Promise.all([
            redisClient.set(
                idTokenKey,
                result.id_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60
                    }
                }
            ),

            redisClient.set(
                refreshTokenKey,
                result.refresh_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60 * 24 * 28
                    }
                }
            )
        ]);

        return result.id_token;

    } catch (error: any) {
        // Re-throw AppErrors as-is; wrap anything else
        if (error instanceof AppError) throw error;
        throw new AppError(
            httpStatus.BAD_GATEWAY,
            error?.message || "Failed to get bKash token"
        );
    }
};