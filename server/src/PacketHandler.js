"use strict";

const {
    ClientPacket,
    ChatFlag,
    PING_TYPES,
    displayName,
    findBannedWord,
    skinOf,
    withSkin,
} = require("@agarddack/shared");
const packets = require("./packet");

/** Longest "[uid/skin]" behind a name. The ids of Firebase accounts have 28 characters. */
const MAX_SKIN_TAG_LENGTH = 36;

/** Allows `limit` events right after each other, and one more every `interval` milliseconds. */
class RateLimiter {
    constructor(limit, interval) {
        this.limit = limit;
        this.interval = interval;
        this.tokens = limit;
        this.updated = Date.now();
    }

    allow(now = Date.now()) {
        this.tokens = Math.min(this.limit, this.tokens + (now - this.updated) / this.interval);
        this.updated = now;
        if (this.tokens < 1) return false;
        this.tokens--;
        return true;
    }
}

/** Reads a UTF-16 string that ends at the first zero or at the end of the packet. */
function readString(buffer, offset, maxLength) {
    const end = Math.min(buffer.length - ((buffer.length - offset) % 2), offset + maxLength * 2);
    const text = offset < end ? buffer.toString("utf16le", offset, end) : "";
    const terminator = text.indexOf("\0");
    return terminator === -1 ? text : text.slice(0, terminator);
}

/** Removes characters that could break the layout of the chat, the leaderboard or the logs. */
const cleanText = (text) =>
    text
        .toWellFormed()
        .replace(/[\p{Cc}\u200b-\u200f\u2028-\u202e\u2066-\u2069]/gu, "")
        .trim();

/** Translates the packets of one client into actions of its player. */
class PacketHandler {
    constructor(gameServer, player) {
        this.gameServer = gameServer;
        this.player = player;
        this.chatLimiter = new RateLimiter(3, 1000);
        this.pingLimiter = new RateLimiter(3, 1500);
        this.authLimiter = new RateLimiter(5, 10000);
        this.handlers = {
            [ClientPacket.SPAWN]: this.onSpawn,
            [ClientPacket.SPECTATE]: this.onSpectate,
            [ClientPacket.MOUSE]: this.onMouse,
            [ClientPacket.SPLIT]: () => (player.pressSplit = true),
            [ClientPacket.EJECT]: () => (player.pressEject = true),
            [ClientPacket.ACTION]: () => (player.pressAction = true),
            [ClientPacket.CHAT]: this.onChat,
            [ClientPacket.PING]: this.onPing,
            [ClientPacket.AUTH]: this.onAuth,
            [ClientPacket.CONNECT]: this.onConnect,
        };
    }

    /** `message` is a Buffer of any length with any content: nothing in it can be trusted. */
    handleMessage(message) {
        if (message.length === 0) return;
        const handler = this.handlers[message[0]];
        if (!handler) return;
        try {
            handler.call(this, message);
        } catch (error) {
            console.error(`${this.gameServer.getName()} Error in packet ${message[0]}:`, error);
        }
    }

    onConnect() {
        this.player.send(packets.setBorder(this.gameServer.config));
        this.player.send(packets.identity(this.player.publicId));
    }

    onSpawn(message) {
        if (this.player.cells.length > 0) return;
        const { playerMaxNickLength } = this.gameServer.config;
        const input = cleanText(readString(message, 1, playerMaxNickLength + MAX_SKIN_TAG_LENGTH));
        const name = cleanText(displayName(input).slice(0, playerMaxNickLength));
        const nickname = withSkin(name, skinOf(input));
        const isValid = name !== "" && !findBannedWord(nickname);
        this.gameServer.spawn(this.player, isValid ? nickname : this.getDefaultName(input));
    }

    getDefaultName(input) {
        const skin = skinOf(input);
        return withSkin(`Agar DDack(${this.player.pID % 1000})`, findBannedWord(skin) ? "" : skin);
    }

    onSpectate() {
        if (this.player.cells.length > 0) return;
        this.gameServer.toggleSpectate(this.player);
    }

    onMouse(message) {
        if (message.length < 17) return;
        const x = message.readDoubleLE(1);
        const y = message.readDoubleLE(9);
        if (Number.isFinite(x) && Number.isFinite(y)) this.player.mouse = { x, y };
    }

    onChat(message) {
        if (message.length < 2) return;
        const direct = (message[1] & ChatFlag.DIRECT) !== 0;
        const textOffset = direct ? 6 : 2;
        if (message.length < textOffset) return;

        const text = cleanText(readString(message, textOffset, this.gameServer.config.chatMaxMessageLength));
        if (!text || findBannedWord(text) || !this.chatLimiter.allow()) return;
        this.gameServer.chat(this.player, text, direct ? message.readUInt32LE(2) : null);
    }

    onPing(message) {
        if (message.length < 10 || message[1] >= PING_TYPES.length || !this.pingLimiter.allow()) return;
        this.gameServer.ping(this.player, message[1], message.readInt32LE(2), message.readInt32LE(6));
    }

    onAuth(message) {
        if (!this.authLimiter.allow()) return;
        let data;
        try {
            data = JSON.parse(message.toString("utf8", 1));
        } catch {
            return;
        }
        if (data === null || typeof data !== "object") return;
        this.gameServer.authenticate(this.player, data);
    }
}

module.exports = { PacketHandler, RateLimiter, readString, cleanText };
