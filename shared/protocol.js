"use strict";

// Packet ids. The full layout of every packet is described in docs/PROTOCOL.md.

/** Client -> server */
const ClientPacket = Object.freeze({
    SPAWN: 0,
    SPECTATE: 1,
    MOUSE: 16,
    SPLIT: 17,
    ACTION: 18,
    EJECT: 21,
    CHAT: 99,
    PING: 100,
    AUTH: 250,
    CONNECT: 255,
});

/** Server -> client */
const ServerPacket = Object.freeze({
    UPDATE_NODES: 16,
    UPDATE_POSITION: 17,
    DRAW_LINE: 21,
    ADD_NODE: 32,
    LEADERBOARD_TEXT: 48,
    LEADERBOARD_FFA: 49,
    LEADERBOARD_TEAMS: 50,
    BORDER: 64,
    IDENTITY: 97,
    PLAYER_STATS: 98,
    CHAT: 99,
    PING: 100,
});

/** Bit flags of the chat packet, in both directions. */
const ChatFlag = Object.freeze({
    DIRECT: 2, // followed by a uint32 (client -> server: public id of the recipient)
});

/** Bit flags of a node inside UPDATE_NODES. */
const NodeFlag = Object.freeze({
    SPIKED: 1,
    HAS_NAME: 2,
    FOOD: 4,
});

/** Map pings. The index in this array is the value sent over the wire. */
const PING_TYPES = Object.freeze([
    { id: "assemble", message: "님이 가고 있음을 알림" },
    { id: "help", message: "님이 지원 요청을 보냄" },
    { id: "missing", message: "님이 적이 사라졌음을 알림" },
    { id: "danger", message: "님이 위험 신호를 보냄" },
]);

/** Largest coordinate that fits the int16 positions of UPDATE_NODES. */
const MAX_COORDINATE = 32767;

module.exports = { ClientPacket, ServerPacket, ChatFlag, NodeFlag, PING_TYPES, MAX_COORDINATE };
