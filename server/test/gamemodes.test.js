"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { GAME_MODE_IDS } = require("../src/gamemodes");
const packets = require("../src/packet");
const { createGame, join, connect, assertConsistent } = require("./helpers");

const LIVELY = {
    foodStartAmount: 200,
    foodSpawnAmount: 20,
    foodMaxAmount: 300,
    virusMinAmount: 15,
    serverBots: 10,
    playerRecombineTime: 5,
};

for (const id of GAME_MODE_IDS) {
    test(`game mode ${id} survives two minutes with bots and random input`, (context) => {
        context.mock.method(console, "log", () => {}); // The debug mode is talkative
        const game = createGame({ ...LIVELY, serverGamemode: id, tourneyMaxPlayers: 11, tourneyPrepTime: 1 });
        const player = connect(game);
        for (let i = 0; i < 2400; i++) {
            if (player.cells.length === 0 && i % 20 === 0) game.spawn(player, "human");
            player.mouse = { x: Math.random() * 5000, y: Math.random() * 5000 };
            player.pressSplit = Math.random() < 0.02;
            player.pressEject = Math.random() < 0.2;
            game.tick();
            if (i % 200 === 0) assertConsistent(assert, game);
        }
        assertConsistent(assert, game);
        packets.updateLeaderboard(game.leaderboard, game.gameMode.packetLB);
    });
}

test("the game mode can be changed while people are playing", () => {
    const game = createGame(LIVELY);
    const player = connect(game);
    const originalConfig = { ...game.config };
    for (const id of [...GAME_MODE_IDS, ...GAME_MODE_IDS.toReversed()]) {
        game.changeGameMode(id);
        for (let i = 0; i < 200; i++) {
            if (player.cells.length === 0) game.spawn(player, "human");
            game.tick();
        }
        assertConsistent(assert, game);
    }
    game.changeGameMode(0);
    assert.deepEqual(game.config, originalConfig);
});

test("two servers in one process do not influence each other", () => {
    const teamZ = createGame({ serverGamemode: 13 });
    const ffa = createGame();
    join(ffa, "big", { x: 1000, y: 1000 }, 500);
    join(ffa, "small", { x: 1010, y: 1000 }, 100);
    join(teamZ, "big", { x: 1000, y: 1000 }, 500);
    join(teamZ, "small", { x: 1010, y: 1000 }, 100);
    teamZ.tick();
    ffa.tick();
    assert.equal(teamZ.nodesPlayer.size, 2, "nobody can be eaten before the game has started");
    assert.equal(ffa.nodesPlayer.size, 1);
});

test("the last player who is alive wins a tournament", () => {
    const game = createGame({
        serverGamemode: 10,
        tourneyMaxPlayers: 2,
        tourneyPrepTime: 1,
        tourneyEndTime: 2,
    });
    const [a, b] = [connect(game), connect(game)];
    game.spawn(a, "a");
    assert.equal(game.run, false);
    game.spawn(b, "b");
    for (let i = 0; i < 60; i++) game.tick();
    assert.equal(game.run, true);
    game.removeCells(b);
    game.updateLeaderboard();
    assert.deepEqual(game.leaderboard, ["Congratulations", "a", "for winning!"]);
    for (let i = 0; i < 100; i++) game.tick();
    assert.equal(game.run, false, "waiting for the next round");
    assert.equal(game.nodesPlayer.size, 0);
});

test("a zombie turns humans into zombies", () => {
    const game = createGame({ serverGamemode: 13 });
    const [a, b] = [connect(game), connect(game)];
    game.spawn(a, "a");
    game.spawn(b, "b");
    for (let i = 0; i < 602; i++) game.tick();
    const [zombie, human] = a.team === 0 ? [a, b] : [b, a];
    assert.equal(zombie.team, 0);
    assert.notEqual(human.team, 0);
    // The first HERO appears at a random place now, and would cure the human
    for (const hero of game.gameMode.heroes) game.removeNode(hero);
    game.moveNode(human.cells[0], 1000, 1000);
    game.moveNode(zombie.cells[0], 1000, 1000);
    for (let i = 0; i < 210; i++) game.tick();
    assert.equal(game.gameMode.winner, 0);
});
