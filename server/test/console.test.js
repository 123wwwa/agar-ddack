"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Console, gameCommands } = require("../src/commands");
const { createGame } = require("./helpers");

test("commands report wrong input instead of throwing", async () => {
    const game = createGame({ serverBots: 1 });
    const console_ = new Console({ gameServers: new Map([[1, game]]), listServers: () => [] });
    for (const name of Object.keys(gameCommands)) {
        if (name === "playerlist") continue; // Prints a table
        assert.equal(typeof (await console_.run(name)), "string", name);
        assert.equal(typeof (await console_.run(`${name} x y z`)), "string", name);
    }
    for (const line of ["", "unknown", "constructor", "help", "select 5", "select 0", "all status"]) {
        assert.equal(typeof (await console_.run(line)), "string", line);
    }
});

test("commands change the game", async () => {
    const game = createGame();
    const bot = game.bots.addBot();
    const console_ = new Console({ gameServers: new Map([[1, game]]) });
    await console_.run(`mass ${bot.pID} 400`);
    assert.equal(bot.cells[0].mass, 400);
    await console_.run(`tp ${bot.pID} 100 200`);
    assert.deepEqual(bot.cells[0].position, { x: 100, y: 200 });
    await console_.run("change virusFeedAmount 3");
    assert.equal(game.config.virusFeedAmount, 3);
    await console_.run("board hello world");
    game.updateLeaderboard();
    assert.deepEqual(game.leaderboard, ["hello", "world"]);
    await console_.run("boardreset");
    game.updateLeaderboard();
    assert.deepEqual(game.leaderboard, [bot]);
    await console_.run("gamemode 13");
    assert.equal(game.gameMode.name, "Zombie Team");
    assert.match(await console_.run("gamemode 99"), /Unknown game mode/);
});
