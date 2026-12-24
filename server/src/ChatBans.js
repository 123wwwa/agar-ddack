"use strict";

const REFRESH_INTERVAL = 60 * 1000;

/** Keeps the active chat bans in memory, so that a message does not need a database query. */
class ChatBans {
    constructor(database) {
        this.database = database;
        this.addresses = new Set();
        this.uids = new Set();
        this.visitorIds = new Set();
        this.timer = null;
    }

    async start() {
        await this.refresh();
        this.timer = setInterval(() => this.refresh(), REFRESH_INTERVAL);
        this.timer.unref();
    }

    stop() {
        clearInterval(this.timer);
    }

    async refresh() {
        try {
            const bans = await this.database.getActiveChatBans();
            const values = (key) => new Set(bans.map((ban) => ban[key]).filter(Boolean));
            this.addresses = values("ip");
            this.uids = values("uid");
            this.visitorIds = values("visitorId");
        } catch (error) {
            console.error(`[Chat] Could not load the chat bans: ${error.message}`);
        }
    }

    isBanned({ address, uid, visitorId }) {
        return this.addresses.has(address) || this.uids.has(uid) || this.visitorIds.has(visitorId);
    }
}

module.exports = ChatBans;
