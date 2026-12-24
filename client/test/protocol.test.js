import assert from "node:assert/strict";
import { test } from "node:test";
import { ClientPacket, ServerPacket } from "@agarddack/shared";
import Cell from "../../server/src/entity/Cell.js";
import packets from "../../server/src/packet/index.js";
import {
    decodePacket,
    encodeAuth,
    encodeChat,
    encodeMouse,
    encodePing,
    encodeSignal,
    encodeSpawn,
} from "../src/game/protocol.js";

// The packets come from the server's own code, so that both sides cannot drift apart

const receive = (buffer) => decodePacket(new Uint8Array(buffer).buffer);
const send = (view) => Buffer.from(view.buffer);
const red = { r: 255, g: 1, b: 0 };
const node = (nodeId, name = "", more = {}) => ({
    nodeId,
    position: { x: -5, y: 300 },
    color: red,
    getSize: () => 32,
    getName: () => name,
    ...more,
});
const sender = { name: "이름[abc]", color: red, publicId: 0xffffffff, uid: "user", accountLevel: 7 };
const decodedSender = { ...sender, color: "#ff0100" };

test("nodes", () => {
    const eaten = node(4, "", { killedBy: node(9) });
    const packet = packets.updateNodes(
        [eaten],
        [node(1, "이름😀"), node(2, "", { spiked: true })],
        [node(3, "", { cellType: Cell.TYPE.FOOD })],
        [node(5)]
    );
    const cell = { x: -5, y: 300, size: 32, color: "#ff0100", isSpiked: false, isFood: false, name: "" };
    assert.deepEqual(receive(packet), {
        type: ServerPacket.UPDATE_NODES,
        eaten: [{ killerId: 9, id: 4 }],
        nodes: [
            { ...cell, id: 1, name: "이름😀" },
            { ...cell, id: 2, isSpiked: true },
            { ...cell, id: 3, isFood: true },
        ],
        removed: [4, 5],
    });
});

test("camera, border and own data", () => {
    const { x, y, zoom } = receive(packets.updatePosition(1.5, -2, 0.25));
    assert.deepEqual({ x, y, zoom }, { x: 1.5, y: -2, zoom: 0.25 });
    assert.deepEqual(receive(packets.drawLine(-3, 4)), { type: ServerPacket.DRAW_LINE, x: -3, y: 4 });
    assert.equal(receive(packets.addNode(node(77))).id, 77);
    assert.equal(receive(packets.identity(0xfffffffe)).publicId, 0xfffffffe);
    assert.deepEqual(receive(packets.playerStats(70000, 12)), {
        type: ServerPacket.PLAYER_STATS,
        exp: 70000,
        kills: 12,
    });
    const border = receive(
        packets.setBorder({ borderLeft: 0, borderTop: 1, borderRight: 6000, borderBottom: 6001 })
    );
    assert.deepEqual(border, { type: ServerPacket.BORDER, left: 0, top: 1, right: 6000, bottom: 6001 });
});

test("leaderboards", () => {
    const player = { cells: [node(6)], level: 40, getName: () => "가" };
    const { players } = receive(packets.updateLeaderboard([player], ServerPacket.LEADERBOARD_FFA));
    assert.deepEqual(players, [{ nodeId: 6, level: 40, name: "가" }]);
    const { lines } = receive(packets.updateLeaderboard(["a", "나"], ServerPacket.LEADERBOARD_TEXT));
    assert.deepEqual(lines, ["a", "나"]);
    const { shares } = receive(packets.updateLeaderboard([0.25, 0.75], ServerPacket.LEADERBOARD_TEAMS));
    assert.deepEqual(shares, [0.25, 0.75]);
});

test("chat and pings", () => {
    const chat = receive(packets.chat(sender, "안녕", { direct: true }));
    assert.deepEqual(chat, { type: ServerPacket.CHAT, isDirect: true, ...decodedSender, message: "안녕" });
    const ping = receive(packets.ping(sender, 3, -10, 20));
    assert.deepEqual(ping, { type: ServerPacket.PING, pingType: 3, x: -10, y: 20, ...decodedSender });
});

test("unknown packets are ignored", () => {
    assert.equal(receive(Buffer.from([200, 1, 2])), null);
});

test("messages for the server", () => {
    assert.deepEqual([...send(encodeSignal(ClientPacket.SPLIT))], [ClientPacket.SPLIT]);
    assert.equal(send(encodeSpawn("이름")).toString("utf16le", 1), "이름");
    const mouse = send(encodeMouse(1.5, -2.5));
    assert.deepEqual([mouse.length, mouse.readDoubleLE(1), mouse.readDoubleLE(9)], [17, 1.5, -2.5]);
    const direct = send(encodeChat("응", 0xffffffff));
    assert.deepEqual(
        [direct[1], direct.readUInt32LE(2), direct.toString("utf16le", 6)],
        [2, 0xffffffff, "응"]
    );
    const chat = send(encodeChat("응"));
    assert.deepEqual([chat[1], chat.toString("utf16le", 2)], [0, "응"]);
    const ping = send(encodePing(2, -7, 8));
    assert.deepEqual([ping[1], ping.readInt32LE(2), ping.readInt32LE(6)], [2, -7, 8]);
    const auth = JSON.parse(send(encodeAuth({ token: "t", visitorId: "v" })).toString("utf8", 1));
    assert.deepEqual(auth, { token: "t", visitorId: "v" });
});
