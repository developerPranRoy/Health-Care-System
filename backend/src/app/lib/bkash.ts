import { response } from "express"
import config from "../config"
import { redisClient } from "./redis";

export const getBkashToken = async () => {
    try {
        const idTokenKey = "bkash:idToken";
        const refreshTokenKey = "bkash:refreshToken";

        let bkashIdToken = await redisClient.get(idTokenKey)
        const bkashIdTokenTTL = await redisClient.ttl(idTokenKey)
        let bkashRefreshIdToken = await redisClient.get(refreshTokenKey)

        // ID token has 10 minutes or less remaining
        if (
            bkashIdToken &&
            bkashIdTokenTTL > 0 &&
            bkashIdTokenTTL <= 600 &&
            bkashRefreshIdToken
        ) {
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
                        refresh_token: bkashRefreshIdToken
                    })
                }
            )

            const bkashRefreshTokenResult = await refreshResponse.json()

            if (!refreshResponse.ok) {
                throw new Error(
                    `bKash refresh token failed: ${JSON.stringify(bkashRefreshTokenResult)}`
                );
            }

            await redisClient.set(
                idTokenKey,
                bkashRefreshTokenResult.id_token,
                {
                    expiration: {
                        type: "EX",
                        value: 60 * 60,
                    },
                }
            );

            if (bkashRefreshTokenResult.refresh_token) {
                await redisClient.set(
                    refreshTokenKey,
                    bkashRefreshTokenResult.refresh_token,
                    {
                        expiration: {
                            type: "EX",
                            value: 60 * 60 * 24 * 28,
                        },
                    }
                );
            }

            return bkashRefreshTokenResult.id_token
        }

        // ID token is still valid
        if (bkashIdToken) {
            return bkashIdToken
        }

        // Generate new ID token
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
        )

        if (!response.ok) {
            const errorData = await response.json();

            throw new Error(
                `bKash Grant token failed: ${JSON.stringify(errorData)}`
            );
        }

        const res = await response.json()

        await redisClient.set(idTokenKey, res.id_token, {
            expiration: {
                type: "EX",
                value: 60 * 60
            }
        })

        await redisClient.set(refreshTokenKey, res.refresh_token, {
            expiration: {
                type: "EX",
                value: 60 * 60 * 24 * 28
            }
        })

        bkashIdToken = res.id_token

        return bkashIdToken;

    } catch (error: any) {
        throw new Error(error.message)
    }
}