"use strict";

const { ServerPacket, ChatFlag, NodeFlag } = require("@agarddack/shared");
const Cell = require("../entity/Cell");
const { PacketWriter, stringSize } = require("./PacketWriter");

// Every function returns a Buffer that can be passed to `socket.send`.
// The layouts are documented in docs/PROTOCOL.md.

/**
 * @param destroyed nodes that left the world while the client could see them
 * @param added     nodes that just came into view (sent with their name)
 * @param updated   nodes the client already knows
 * @param hidden    nodes that went out of view
 */
function updateNodes(destroyed, added, updated, hidden) {
    const names = added.map((node) => node.getName());
    let size = 3 + destroyed.length * 8 + (added.length + updated.length) * 14 + 4;
    size += 4 + (destroyed.length + hidden.length) * 4;
    for (const name of names) if (name) size += stringSize(name);

    const writer = new PacketWriter(size);
    writer.uint8(ServerPacket.UPDATE_NODES).uint16(destroyed.length);
    for (const node of destroyed) {
        writer.uint32(node.killedBy ? node.killedBy.nodeId : 0).uint32(node.nodeId);
    }

    added.forEach((node, i) => writeNode(writer, node, names[i]));
    for (const node of updated) writeNode(writer, node, "");
    writer.uint32(0); // End of the nodes

    writer.uint32(destroyed.length + hidden.length);
    for (const node of destroyed) writer.uint32(node.nodeId);
    for (const node of hidden) writer.uint32(node.nodeId);
    return writer.finish();
}

function writeNode(writer, node, name) {
    let flags = 0;
    if (node.spiked) flags |= NodeFlag.SPIKED;
    if (name) flags |= NodeFlag.HAS_NAME;
    if (node.cellType === Cell.TYPE.FOOD) flags |= NodeFlag.FOOD;
    writer
        .uint32(node.nodeId)
        .int16(node.position.x)
        .int16(node.position.y)
        .int16(node.getSize())
        .color(node.color)
        .uint8(flags);
    if (name) writer.string(name);
}

/** Tells the client that it controls this node. */
function addNode(node) {
    return new PacketWriter(5).uint8(ServerPacket.ADD_NODE).uint32(node.nodeId).finish();
}

/** Moves the camera of a spectator. */
function updatePosition(x, y, zoom) {
    return new PacketWriter(13)
        .uint8(ServerPacket.UPDATE_POSITION)
        .float32(x)
        .float32(y)
        .float32(zoom)
        .finish();
}

function drawLine(x, y) {
    return new PacketWriter(5).uint8(ServerPacket.DRAW_LINE).int16(x).int16(y).finish();
}

function setBorder({ borderLeft, borderTop, borderRight, borderBottom }) {
    return new PacketWriter(33)
        .uint8(ServerPacket.BORDER)
        .float64(borderLeft)
        .float64(borderTop)
        .float64(borderRight)
        .float64(borderBottom)
        .finish();
}

/** Tells the client its own public id. */
function identity(publicId) {
    return new PacketWriter(5).uint8(ServerPacket.IDENTITY).uint32(publicId).finish();
}

/** Experience and kills of the current life. */
function playerStats(exp, kills) {
    return new PacketWriter(7).uint8(ServerPacket.PLAYER_STATS).uint32(exp).uint16(kills).finish();
}

/** `type` is one of the LEADERBOARD_* packet ids and decides what `entries` contains. */
function updateLeaderboard(entries, type) {
    switch (type) {
        case ServerPacket.LEADERBOARD_TEXT: {
            const size = entries.reduce((sum, line) => sum + stringSize(line), 5);
            const writer = new PacketWriter(size).uint8(type).uint32(entries.length);
            for (const line of entries) writer.string(line);
            return writer.finish();
        }
        case ServerPacket.LEADERBOARD_FFA: {
            const size = entries.reduce((sum, player) => sum + 8 + stringSize(player.getName()), 5);
            const writer = new PacketWriter(size).uint8(type).uint32(entries.length);
            for (const player of entries) {
                writer
                    .uint32(player.cells.length > 0 ? player.cells[0].nodeId : 0)
                    .uint32(player.level)
                    .string(player.getName());
            }
            return writer.finish();
        }
        case ServerPacket.LEADERBOARD_TEAMS: {
            const writer = new PacketWriter(5 + entries.length * 4).uint8(type).uint32(entries.length);
            for (const share of entries) writer.float32(share);
            return writer.finish();
        }
        default:
            throw new RangeError(`Unknown leaderboard type ${type}`);
    }
}

function chat({ name, color, publicId, uid, accountLevel }, message, { direct = false } = {}) {
    const size = 13 + stringSize(name) + stringSize(uid) + stringSize(message);
    return new PacketWriter(size)
        .uint8(ServerPacket.CHAT)
        .uint8(direct ? ChatFlag.DIRECT : 0)
        .color(color)
        .uint32(publicId)
        .uint32(accountLevel)
        .string(name)
        .string(uid)
        .string(message)
        .finish();
}

/** A marker on the map. `type` is an index into PING_TYPES. */
function ping({ name, color, publicId, uid, accountLevel }, type, x, y) {
    return new PacketWriter(21 + stringSize(name) + stringSize(uid))
        .uint8(ServerPacket.PING)
        .uint8(type)
        .int32(x)
        .int32(y)
        .color(color)
        .uint32(publicId)
        .uint32(accountLevel)
        .string(name)
        .string(uid)
        .finish();
}

module.exports = {
    updateNodes,
    addNode,
    updatePosition,
    drawLine,
    setBorder,
    identity,
    playerStats,
    updateLeaderboard,
    chat,
    ping,
};
