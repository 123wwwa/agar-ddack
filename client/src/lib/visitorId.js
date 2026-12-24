let visitorId = null;

/** An id of this browser, which moderators use to ban people without an account. "" if there is none. */
export function getVisitorId() {
    visitorId ||= import("@fingerprintjs/fingerprintjs")
        // Without `monitoring: false`, the library sometimes contacts its developers
        .then(({ default: FingerprintJS }) => FingerprintJS.load({ monitoring: false }))
        .then((agent) => agent.get())
        .then((result) => result.visitorId)
        .catch(() => "");
    return visitorId;
}
