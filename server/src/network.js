"use strict";

/**
 * Address of the client behind a request. X-Forwarded-For is only used for the number of proxies
 * that are known to be in front of the server, because clients can send that header themselves.
 */
function clientAddress(request, trustedProxies = 0) {
    let address = request.socket.remoteAddress || "";
    if (trustedProxies > 0) {
        const forwarded = String(request.headers["x-forwarded-for"] || "")
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean);
        address = forwarded[Math.max(0, forwarded.length - trustedProxies)] || address;
    }
    return address.replace(/^::ffff:/, "").slice(0, 45);
}

module.exports = { clientAddress };
