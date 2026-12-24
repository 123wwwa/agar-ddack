import { ClientPacket, ServerPacket, ChatFlag, NodeFlag } from "@agarddack/shared";

// Binary messages between the client and a game server, see docs/PROTOCOL.md.
// All numbers are little-endian.

/* ---------- Client -> server ---------- */

function createMessage(type, size) {
    const view = new DataView(new ArrayBuffer(size));
    view.setUint8(0, type);
    return view;
}

function writeText(view, offset, text) {
    for (let i = 0; i < text.length; i++) view.setUint16(offset + i * 2, text.charCodeAt(i), true);
}

/** A message without content, like SPLIT or EJECT. */
export const encodeSignal = (type) => createMessage(type, 1);

export function encodeSpawn(name) {
    const view = createMessage(ClientPacket.SPAWN, 1 + name.length * 2);
    writeText(view, 1, name);
    return view;
}

export function encodeMouse(x, y) {
    const view = createMessage(ClientPacket.MOUSE, 17);
    view.setFloat64(1, x, true);
    view.setFloat64(9, y, true);
    return view;
}

/** With a recipient, only that player gets the message. */
export function encodeChat(text, recipientId = null) {
    const isDirect = recipientId !== null;
    const textOffset = isDirect ? 6 : 2;
    const view = createMessage(ClientPacket.CHAT, textOffset + text.length * 2);
    view.setUint8(1, isDirect ? ChatFlag.DIRECT : 0);
    if (isDirect) view.setUint32(2, recipientId, true);
    writeText(view, textOffset, text);
    return view;
}

export function encodePing(type, x, y) {
    const view = createMessage(ClientPacket.PING, 10);
    view.setUint8(1, type);
    view.setInt32(2, x, true);
    view.setInt32(6, y, true);
    return view;
}

export function encodeAuth({ token, visitorId }) {
    const json = new TextEncoder().encode(JSON.stringify({ token, visitorId }));
    const view = createMessage(ClientPacket.AUTH, 1 + json.length);
    new Uint8Array(view.buffer).set(json, 1);
    return view;
}

/* ---------- Server -> client ---------- */

class PacketReader {
    constructor(buffer) {
        this.view = new DataView(buffer);
        this.offset = 0;
    }

    uint8() {
        return this.view.getUint8(this.offset++);
    }

    uint16() {
        this.offset += 2;
        return this.view.getUint16(this.offset - 2, true);
    }

    int16() {
        this.offset += 2;
        return this.view.getInt16(this.offset - 2, true);
    }

    uint32() {
        this.offset += 4;
        return this.view.getUint32(this.offset - 4, true);
    }

    int32() {
        this.offset += 4;
        return this.view.getInt32(this.offset - 4, true);
    }

    float32() {
        this.offset += 4;
        return this.view.getFloat32(this.offset - 4, true);
    }

    float64() {
        this.offset += 8;
        return this.view.getFloat64(this.offset - 8, true);
    }

    color() {
        const value = (this.uint8() << 16) | (this.uint8() << 8) | this.uint8();
        return `#${value.toString(16).padStart(6, "0")}`;
    }

    string() {
        let text = "";
        for (let code = this.uint16(); code !== 0; code = this.uint16()) text += String.fromCharCode(code);
        return text;
    }

    list(length, read) {
        const items = [];
        for (let i = 0; i < length; i++) items.push(read());
        return items;
    }
}

function readNodes(reader) {
    const nodes = [];
    for (let id = reader.uint32(); id !== 0; id = reader.uint32()) {
        const x = reader.int16();
        const y = reader.int16();
        const size = reader.int16();
        const color = reader.color();
        const flags = reader.uint8();
        const name = flags & NodeFlag.HAS_NAME ? reader.string() : "";
        nodes.push({
            id,
            x,
            y,
            size,
            color,
            name,
            isSpiked: (flags & NodeFlag.SPIKED) !== 0,
            isFood: (flags & NodeFlag.FOOD) !== 0,
        });
    }
    return nodes;
}

const readSender = (reader) => ({
    color: reader.color(),
    publicId: reader.uint32(),
    accountLevel: reader.uint32(),
    name: reader.string(),
    uid: reader.string(),
});

const decoders = {
    [ServerPacket.UPDATE_NODES]: (reader) => ({
        eaten: reader.list(reader.uint16(), () => ({ killerId: reader.uint32(), id: reader.uint32() })),
        nodes: readNodes(reader),
        removed: reader.list(reader.uint32(), () => reader.uint32()),
    }),
    [ServerPacket.UPDATE_POSITION]: (reader) => ({
        x: reader.float32(),
        y: reader.float32(),
        zoom: reader.float32(),
    }),
    [ServerPacket.DRAW_LINE]: (reader) => ({ x: reader.int16(), y: reader.int16() }),
    [ServerPacket.ADD_NODE]: (reader) => ({ id: reader.uint32() }),
    [ServerPacket.LEADERBOARD_TEXT]: (reader) => ({
        lines: reader.list(reader.uint32(), () => reader.string()),
    }),
    [ServerPacket.LEADERBOARD_FFA]: (reader) => ({
        players: reader.list(reader.uint32(), () => ({
            nodeId: reader.uint32(),
            level: reader.uint32(),
            name: reader.string(),
        })),
    }),
    [ServerPacket.LEADERBOARD_TEAMS]: (reader) => ({
        shares: reader.list(reader.uint32(), () => reader.float32()),
    }),
    [ServerPacket.BORDER]: (reader) => ({
        left: reader.float64(),
        top: reader.float64(),
        right: reader.float64(),
        bottom: reader.float64(),
    }),
    [ServerPacket.IDENTITY]: (reader) => ({ publicId: reader.uint32() }),
    [ServerPacket.PLAYER_STATS]: (reader) => ({ exp: reader.uint32(), kills: reader.uint16() }),
    [ServerPacket.CHAT]: (reader) => ({
        isDirect: (reader.uint8() & ChatFlag.DIRECT) !== 0,
        ...readSender(reader),
        message: reader.string(),
    }),
    [ServerPacket.PING]: (reader) => ({
        pingType: reader.uint8(),
        x: reader.int32(),
        y: reader.int32(),
        ...readSender(reader),
    }),
};

/** Turns a message of the server into an object, or null if this client does not know it. */
export function decodePacket(buffer) {
    const reader = new PacketReader(buffer);
    const type = reader.uint8();
    const decode = decoders[type];
    return decode ? { type, ...decode(reader) } : null;
}
