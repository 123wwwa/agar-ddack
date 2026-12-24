"use strict";

const { createRemoteJWKSet, jwtVerify } = require("jose");

const GOOGLE_KEYS = new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
);

/**
 * Verifies Firebase ID tokens. Only the project id is needed for that: the signature is checked
 * against the public keys of Google, so there is no service account key on this server.
 *
 * @returns an async function (token) => uid, which resolves to "" if the token is not valid
 */
function createTokenVerifier(projectId, keys = createRemoteJWKSet(GOOGLE_KEYS)) {
    if (!projectId) return async () => "";

    return async function verifyToken(token) {
        if (typeof token !== "string" || token === "") return "";
        try {
            const { payload } = await jwtVerify(token, keys, {
                algorithms: ["RS256"],
                audience: projectId,
                issuer: `https://securetoken.google.com/${projectId}`,
            });
            return typeof payload.sub === "string" && payload.sub.length <= 128 ? payload.sub : "";
        } catch (error) {
            console.warn(`[Auth] Rejected a token: ${error.code || error.message}`);
            return "";
        }
    };
}

module.exports = { createTokenVerifier };
