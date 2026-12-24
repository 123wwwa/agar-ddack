"use strict";

const { createHmac, randomBytes } = require("node:crypto");

/**
 * Players can block each other and send direct messages, so clients need a stable id for every
 * player. Handing out the IP address (or a plain hash of it, which is easy to reverse) would leak
 * it, so the id is a keyed hash that only this server can compute.
 */
function createPublicIds(secret) {
    const key = secret || randomBytes(32);
    return function publicId({ uid, address }) {
        const subject = uid ? `uid:${uid}` : `ip:${address}`;
        return createHmac("sha256", key).update(subject).digest().readUInt32LE(0) || 1;
    };
}

module.exports = { createPublicIds };
