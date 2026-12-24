"use strict";

// Measures how long one tick takes, without a network. Usage: npm run bench [players] [bots]

const { GameServer, DEFAULT_CONFIG, TICK_LENGTH } = require("../src/GameServer");
const { loadIni } = require("../src/config");
const { createServices, connect } = require("../test/helpers");

const [playerCount = 30, botCount = 20] = process.argv.slice(2).map(Number);
const WARM_UP_TICKS = 400;
const TICKS = 2000;

const config = { ...loadIni("gameserver1.ini", DEFAULT_CONFIG), serverBots: botCount };
const game = new GameServer({ id: 1, port: 0, config, services: createServices() });
game.init();

const players = Array.from({ length: playerCount }, () => connect(game));
for (const player of players) player.socket.send = () => {};

function run(ticks) {
    for (let i = 0; i < ticks; i++) {
        for (const player of players) {
            if (player.cells.length === 0 && i % 40 === 0) game.spawn(player, "player");
            if (Math.random() < 0.02) player.mouse = game.getRandomPosition();
            player.pressSplit = Math.random() < 0.01;
            player.pressEject = Math.random() < 0.05;
        }
        game.tick();
    }
}

run(WARM_UP_TICKS);
const start = process.hrtime.bigint();
run(TICKS);
const time = Number(process.hrtime.bigint() - start) / 1e6 / TICKS;
console.log(`${playerCount} players, ${botCount} bots, ${game.nodes.length} nodes`);
console.log(
    `${time.toFixed(3)} ms per tick (${((time / TICK_LENGTH) * 100).toFixed(1)}% of the available time)`
);
