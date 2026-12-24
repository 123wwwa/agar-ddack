"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test, before, after } = require("node:test");
const WebSocket = require("ws");
const { ClientPacket, ServerPacket } = require("@agarddack/shared");
const { GameServer } = require("../src/GameServer");
const { RateLimiter, readString, cleanText } = require("../src/PacketHandler");
const { clientAddress } = require("../src/network");
const { createServices } = require("./helpers");

let game;

before(async () => {
    game = new GameServer({
        id: 1,
        port: 0,
        config: { serverMaxConnections: 3 },
        services: createServices(),
    });
    await game.start();
});

after(() => game.stop());

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function open() {
    const socket = new WebSocket(`ws://127.0.0.1:${game.port}`);
    socket.packets = [];
    socket.on("message", (message) => socket.packets.push(message));
    await once(socket, "open");
    return socket;
}

async function close(socket) {
    socket.close();
    await once(socket, "close");
    await pause(20);
}

const has = (socket, id) => socket.packets.some((packet) => packet[0] === id);

test("a client can connect and play", async () => {
    const socket = await open();
    socket.send(Buffer.from([ClientPacket.CONNECT]));
    socket.send(Buffer.concat([Buffer.from([ClientPacket.SPAWN]), Buffer.from("tester", "utf16le")]));
    await pause(1300);
    for (const id of ["BORDER", "IDENTITY", "ADD_NODE", "UPDATE_NODES", "LEADERBOARD_FFA"]) {
        assert.ok(has(socket, ServerPacket[id]), id);
    }
    const [player] = game.players;
    assert.equal(player.name, "tester");
    await close(socket);
});

test("malformed packets do not harm the server", async () => {
    const sockets = await Promise.all([open(), open(), open()]);
    const attack = async (socket, index) => {
        let count = 0;
        for (let id = index; id < 256; id += sockets.length) {
            for (const length of [0, 1, 2, 5, 9, 16, 21]) {
                socket.send(Buffer.concat([Buffer.from([id]), Buffer.alloc(length, 255)]));
                if (++count % 150 === 0) await pause(1050); // Stay below the limit of messages per second
            }
        }
        socket.send(Buffer.alloc(0));
        socket.send("a text message");
        await pause(100);
        assert.equal(socket.readyState, WebSocket.OPEN);
    };
    await Promise.all(sockets.map(attack));
    for (const player of game.players) {
        assert.ok(Number.isFinite(player.mouse.x) && Number.isFinite(player.mouse.y));
    }
    await Promise.all(sockets.map(close));
});

test("names and messages with banned words are not accepted", async () => {
    const socket = await open();
    const text = (id, value) => Buffer.concat([Buffer.from(id), Buffer.from(value, "utf16le")]);
    socket.send(text([ClientPacket.CHAT, 0], "병신"));
    socket.send(text([ClientPacket.CHAT, 0], "안녕"));
    socket.send(text([ClientPacket.SPAWN], "병신[abc]"));
    await pause(100);
    assert.equal(socket.packets.filter((packet) => packet[0] === ServerPacket.CHAT).length, 1);
    const [player] = game.players;
    assert.match(player.name, /^Agar DDack\(\d+\)\[abc\]$/);
    await close(socket);
});

test("the limit for names does not cut off the skin", async () => {
    const maxLength = game.config.playerMaxNickLength;
    const skin = `${"u".repeat(28)}/abcde`;
    const names = {
        [`tester[${skin}]`]: `tester[${skin}]`,
        [`${"n".repeat(maxLength + 5)}[smile]`]: `${"n".repeat(maxLength)}[smile]`,
        ["병[x]신"]: /^Agar DDack\(\d+\)/,
    };
    for (const [input, expected] of Object.entries(names)) {
        const socket = await open();
        socket.send(Buffer.concat([Buffer.from([ClientPacket.SPAWN]), Buffer.from(input, "utf16le")]));
        await pause(100);
        const [player] = game.players;
        if (typeof expected === "string") assert.equal(player.name, expected);
        else assert.match(player.name, expected);
        await close(socket);
    }
});

test("floods and huge messages end the connection", async () => {
    const flood = await open();
    for (let i = 0; i < 500; i++) flood.send(Buffer.from([ClientPacket.SPLIT]));
    await once(flood, "close");

    const huge = await open();
    huge.send(Buffer.alloc(100 * 1024));
    await once(huge, "close");
    await pause(20);
});

test("the server does not accept more players than allowed", async () => {
    const sockets = [await open(), await open(), await open()];
    await pause(20);
    const rejected = await open();
    const [code] = await once(rejected, "close");
    assert.equal(code, 1013);
    await Promise.all(sockets.map(close));
});

test("RateLimiter refills over time", () => {
    const limiter = new RateLimiter(2, 100);
    const now = Date.now();
    // prettier-ignore
    assert.deepEqual([0, 0, 0, 50, 100, 150].map((time) => limiter.allow(now + time)), [
        true, true, false, false, true, false,
    ]);
});

test("readString stops at the end of the packet", () => {
    const packet = Buffer.concat([Buffer.from([0]), Buffer.from("abc\0def", "utf16le"), Buffer.from([1])]);
    assert.equal(readString(packet, 1, 100), "abc");
    assert.equal(readString(packet, 1, 2), "ab");
    assert.equal(readString(packet, 100, 10), "");
});

test("cleanText removes invisible and broken characters", () => {
    assert.equal(cleanText("  안녕\u202e\u0007 a\ud800  "), "안녕 a\ufffd");
});

test("X-Forwarded-For is only used for known proxies", () => {
    const request = {
        socket: { remoteAddress: "::ffff:10.0.0.1" },
        headers: { "x-forwarded-for": "6.6.6.6, 1.2.3.4" },
    };
    assert.equal(clientAddress(request, 0), "10.0.0.1");
    assert.equal(clientAddress(request, 1), "1.2.3.4");
});
