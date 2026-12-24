"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { CONFIG_DIR } = require("../config");
const BotPlayer = require("./BotPlayer");

const NAMES_FILE = path.join(CONFIG_DIR, "botnames.txt");

function readNames() {
    try {
        return fs
            .readFileSync(NAMES_FILE, "utf8")
            .split(/\r?\n/)
            .map((name) => name.trim())
            .filter(Boolean);
    } catch {
        return []; // The file is optional
    }
}

/** Adds bots to a game server and gives them names. */
class BotLoader {
    constructor(gameServer) {
        this.gameServer = gameServer;
        this.names = readNames();
    }

    takeName() {
        if (this.names.length === 0) return `Agar DDack(${Math.floor(Math.random() * 1000)})`;
        return this.names.splice(Math.floor(Math.random() * this.names.length), 1)[0];
    }

    addBot() {
        const bot = new BotPlayer(this.gameServer);
        this.gameServer.players.add(bot);
        this.gameServer.spawn(bot, this.takeName());
        return bot;
    }

    /** Removes all bots. */
    reset() {
        for (const player of this.gameServer.players) {
            if (!player.isBot) continue;
            this.gameServer.removeCells(player);
            this.gameServer.players.delete(player);
        }
        this.names = readNames();
    }
}

module.exports = BotLoader;
