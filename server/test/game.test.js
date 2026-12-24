"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { ServerPacket } = require("@agarddack/shared");
const { Food, Virus } = require("../src/entity");
const { STREAK_MIN_PLAYED_TIME } = require("../src/GameServer");
const { createGame, createServices, connect, join, assertConsistent } = require("./helpers");

const ticks = (game, count) => {
    for (let i = 0; i < count; i++) game.tick();
};

test("a player eats food, grows and gets experience", () => {
    const game = createGame();
    const player = join(game, "a", { x: 1000, y: 1000 });
    game.addNode(new Food(game.getNextNodeId(), null, { x: 1010, y: 1000 }, 16));
    game.tick();
    assert.equal(player.cells[0].mass, 116);
    assert.equal(player.exp, 20);
    assert.equal(game.currentFood, 0);
    assertConsistent(assert, game);
});

test("a big player eats a small one and gets a part of the experience", () => {
    const game = createGame();
    const big = join(game, "big", { x: 1000, y: 1000 }, 500);
    const small = join(game, "small", { x: 1010, y: 1000 }, 100);
    small.addExp(1000);
    game.tick();
    assert.equal(small.cells.length, 0);
    assert.equal(big.cells[0].mass, 600);
    assert.equal(big.exp, 550);
    assert.equal(big.kills, 1);
    assert.equal(small.exp, 0);
});

test("players of a similar size do not eat each other", () => {
    const game = createGame();
    join(game, "a", { x: 1000, y: 1000 }, 120);
    join(game, "b", { x: 1000, y: 1000 }, 100);
    game.tick();
    assert.equal(game.nodesPlayer.size, 2);
});

test("clients learn which cell ate a node", () => {
    const game = createGame();
    const big = join(game, "big", { x: 1000, y: 1000 }, 500);
    const small = join(game, "small", { x: 1400, y: 1000 }, 100);
    const [eater, victim] = [big.cells[0].nodeId, small.cells[0].nodeId];
    game.tick(); // Now they see each other
    game.moveNode(small.cells[0], 1010, 1000);
    game.tick();
    const packet = big.socket
        .ofType(ServerPacket.UPDATE_NODES)
        .find((buffer) => buffer.readUInt16LE(1) === 1);
    assert.equal(packet.readUInt32LE(3), eater);
    assert.equal(packet.readUInt32LE(7), victim);
});

test("split cells separate and merge again", () => {
    const game = createGame({ playerRecombineTime: 1 });
    const player = join(game, "a", { x: 2500, y: 2500 }, 200);
    player.mouse = { x: 3500, y: 2500 };
    player.pressSplit = true;
    game.tick();
    assert.equal(player.cells.length, 2);
    assert.equal(player.cells[0].mass, 100);
    ticks(game, 200);
    assert.equal(player.cells.length, 1);
    assert.equal(Math.round(player.cells[0].mass), 200);
    assertConsistent(assert, game);
});

test("cells are equally fast in every direction, and heavy ones are slower", () => {
    const speed = (mass, x, y) => {
        const game = createGame();
        const player = join(game, "a", { x: 2500, y: 2500 }, mass);
        player.mouse = { x: 2500 + x * 10000, y: 2500 + y * 10000 };
        ticks(game, 20);
        const { position } = player.cells[0];
        return Math.hypot(position.x - 2500, position.y - 2500) / 20;
    };
    for (const [x, y] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
    ]) {
        assert.ok(Math.abs(speed(120, x, y) - 19.41) < 0.01);
        assert.ok(Math.abs(speed(5000, x, y) - 8.47) < 0.01);
    }
});

test("nobody gets more cells than allowed", () => {
    const game = createGame();
    const player = join(game, "a", { x: 2500, y: 2500 }, 20000);
    player.mouse = { x: 3500, y: 2500 };
    for (let i = 0; i < 10; i++) {
        player.pressSplit = true;
        game.tick();
    }
    assert.equal(player.cells.length, 16);
});

test("eating a virus bursts the cell and keeps the total mass", () => {
    const game = createGame();
    const player = join(game, "a", { x: 2500, y: 2500 }, 5000);
    game.addNode(new Virus(game.getNextNodeId(), null, { x: 2500, y: 2500 }, 100));
    game.tick();
    assert.equal(player.cells.length, 16);
    assert.ok(Math.abs(player.cells.reduce((sum, cell) => sum + cell.mass, 0) - 5100) < 1);
    ticks(game, 100);
    assertConsistent(assert, game);
});

test("a virus that is fed often enough shoots a new one", () => {
    const game = createGame({ virusFeedAmount: 5 });
    const player = join(game, "a", { x: 2000, y: 2500 }, 1000);
    player.mouse = { x: 3000, y: 2500 };
    game.addNode(new Virus(game.getNextNodeId(), null, { x: 2700, y: 2500 }, 100));
    game.run = true;
    for (let i = 0; i < 60 && game.nodesVirus.size < 2; i++) {
        player.cells[0].position.x = 2000;
        player.pressEject = true;
        game.tick();
    }
    assert.ok(game.nodesVirus.size >= 2);
});

test("a killing streak is announced once the victim has played long enough", () => {
    const game = createGame();
    const killer = join(game, "killer", { x: 1000, y: 1000 }, 5000);
    for (const offset of [0, STREAK_MIN_PLAYED_TIME + 1000]) {
        const victim = join(game, "victim", { x: 1000, y: 1000 }, 100);
        victim.startTime = Date.now() - offset;
        game.tick();
    }
    assert.equal(killer.kills, 2);
    assert.equal(killer.killStreak, 1);
    assert.equal(killer.socket.ofType(ServerPacket.CHAT).length, 1);
});

test("a finished game is stored once, together with its kills", async () => {
    const saved = [];
    const services = createServices();
    services.database.saveGame = async (result) => saved.push(result);
    const game = createGame({}, services);
    const player = join(game, "a", { x: 1000, y: 1000 }, 500);
    player.uid = "uid-a";
    player.addExp(12000);
    player.kills = 3;
    join(game, "b", { x: 1000, y: 1000 }, 5000);
    game.tick();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].uid, "uid-a");
    assert.equal(saved[0].exp, 12000);
    assert.equal(saved[0].kills, 3);
    assert.equal(player.accountLevel, 1);
});

test("results of bots are not stored", () => {
    const saved = [];
    const services = createServices();
    services.database.saveGame = async (result) => saved.push(result);
    const game = createGame({}, services);
    const bot = game.bots.addBot();
    bot.addExp(500);
    game.removeCells(bot);
    assert.equal(saved.length, 0);
});

test("the cells of a disconnected player stay for a while and do not move", () => {
    const game = createGame({ playerDisconnectTime: 2 });
    const player = join(game, "a", { x: 1000, y: 1000 });
    player.mouse = { x: 2000, y: 2000 };
    game.onDisconnect(player);
    ticks(game, 20);
    assert.equal(player.cells.length, 1);
    assert.deepEqual(player.cells[0].position, { x: 1000, y: 1000 });
    ticks(game, 60);
    assert.equal(player.cells.length, 0);
    assert.equal(game.disconnectedPlayers.size, 0);
});

test("chat reaches everybody, and direct messages only the recipient", () => {
    const game = createGame();
    const [a, b, c] = ["a", "b", "c"].map((name, i) => join(game, name, { x: 500 + i * 1000, y: 500 }));
    game.chat(a, "hello", null);
    game.chat(a, "secret", b.publicId);
    const count = (player) => player.socket.ofType(ServerPacket.CHAT).length;
    assert.deepEqual([a, b, c].map(count), [2, 2, 1]);
});

test("banned people cannot chat, and nobody else sees their messages", () => {
    const game = createGame();
    const a = join(game, "a", { x: 500, y: 500 });
    const b = join(game, "b", { x: 1500, y: 500 });
    game.services.chatBans.addresses.add(a.address);
    game.chat(a, "spam", null);
    assert.equal(b.socket.ofType(ServerPacket.CHAT).length, 0);
    assert.equal(a.socket.ofType(ServerPacket.CHAT).length, 1);
});

test("signing in changes the public id, and invalid tokens are ignored", async () => {
    const game = createGame();
    const player = connect(game);
    const guestId = player.publicId;
    await game.authenticate(player, { token: "forged" });
    assert.equal(player.uid, "");
    assert.equal(player.publicId, guestId);
    await game.authenticate(player, { token: "valid-abc", visitorId: "../x" });
    assert.equal(player.uid, "abc");
    assert.notEqual(player.publicId, guestId);
    assert.equal(player.visitorId, "");
});

test("what a client has been told matches what it can see", () => {
    const game = createGame({
        foodStartAmount: 300,
        foodSpawnAmount: 20,
        foodMaxAmount: 400,
        virusMinAmount: 20,
        serverBots: 8,
    });
    const player = join(game, "a", { x: 2500, y: 2500 }, 1000);
    const known = new Set();
    for (let i = 0; i < 600; i++) {
        player.mouse = { x: Math.random() * 5000, y: Math.random() * 5000 };
        player.pressSplit = i % 50 === 0;
        player.pressEject = i % 7 === 0;
        if (player.cells.length === 0) game.spawn(player, "a");
        game.tick();
        for (const packet of player.socket.sent.splice(0)) {
            if (packet[0] === ServerPacket.UPDATE_NODES) applyUpdate(packet, known);
        }
        const visible = new Set([...player.visibleNodes].map((node) => node.nodeId));
        assert.deepEqual([...known].sort(), [...visible].sort(), `tick ${i}`);
    }
    assertConsistent(assert, game);
});

/** Reads an UPDATE_NODES packet the way the client does. */
function applyUpdate(packet, known) {
    let offset = 1;
    const eaten = packet.readUInt16LE(offset);
    offset += 2 + eaten * 8;
    for (;;) {
        const id = packet.readUInt32LE(offset);
        offset += 4;
        if (id === 0) break;
        offset += 9;
        const flags = packet[offset++];
        if (flags & 2) {
            while (packet.readUInt16LE(offset) !== 0) offset += 2;
            offset += 2;
        }
        known.add(id);
    }
    const removed = packet.readUInt32LE(offset);
    offset += 4;
    for (let i = 0; i < removed; i++, offset += 4) known.delete(packet.readUInt32LE(offset));
    assert.equal(offset, packet.length);
}

test("spectators keep watching the same player when the ranking changes", () => {
    const game = createGame();
    const first = join(game, "first", { x: 1000, y: 1000 });
    const second = join(game, "second", { x: 3000, y: 3000 });
    const spectator = connect(game);
    game.leaderboard = [first, second];

    game.toggleSpectate(spectator); // Free camera
    game.toggleSpectate(spectator);
    assert.equal(game.getSpectateTarget(spectator), first);
    game.leaderboard = [second, first];
    assert.equal(game.getSpectateTarget(spectator), first);
    game.switchSpectator(spectator);
    assert.equal(game.getSpectateTarget(spectator), second);

    game.removeCells(second);
    game.leaderboard = [first];
    assert.equal(game.getSpectateTarget(spectator), first);
});
