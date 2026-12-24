"use strict";

const { Food, Virus } = require("./entity");
const { ServerPacket } = require("@agarddack/shared");

class CommandError extends Error {}

function number(value, name) {
    const result = Number(value);
    if (value === undefined || value === "" || !Number.isFinite(result)) {
        throw new CommandError(`${name} has to be a number`);
    }
    return result;
}

function findPlayer(gameServer, id) {
    const pID = number(id, "The player id");
    for (const player of gameServer.players) if (player.pID === pID) return player;
    throw new CommandError(`There is no player with the id ${pID}`);
}

function position(x, y) {
    return { x: number(x, "x"), y: number(y, "y") };
}

/** Commands for a game server. They return the text that is printed. */
const gameCommands = {
    addbot: {
        usage: "[amount]",
        run(gameServer, [amount = 1]) {
            const count = number(amount, "The amount");
            for (let i = 0; i < count; i++) gameServer.bots.addBot();
            return `Added ${count} bots`;
        },
    },
    ban: {
        usage: "<ip>",
        run(gameServer, [address]) {
            if (!address) throw new CommandError("Please enter an IP address");
            gameServer.bannedAddresses.add(address);
            for (const player of gameServer.players) {
                if (player.socket && player.address === address) player.socket.close(1008, "Banned");
            }
            return `Banned ${address}`;
        },
    },
    banlist: {
        usage: "[clear]",
        run(gameServer, [action]) {
            if (action === "clear") gameServer.bannedAddresses.clear();
            const { size } = gameServer.bannedAddresses;
            return [`${size} banned IP addresses`, ...gameServer.bannedAddresses].join("\n");
        },
    },
    board: {
        usage: "<words> (replaces the leaderboard)",
        run(gameServer, words) {
            const { gameMode } = gameServer;
            gameMode.packetLB = ServerPacket.LEADERBOARD_TEXT;
            gameMode.specByLeaderboard = false;
            gameMode.getLeaderboard = () => words;
            return "Changed the leaderboard";
        },
    },
    boardreset: {
        run(gameServer) {
            const { gameMode } = gameServer;
            const original = new gameMode.constructor();
            delete gameMode.getLeaderboard; // The method of the class becomes visible again
            gameMode.packetLB = original.packetLB;
            gameMode.specByLeaderboard = original.specByLeaderboard;
            return "Reset the leaderboard";
        },
    },
    change: {
        usage: "<option> <value>",
        run(gameServer, [key, value]) {
            if (!Object.hasOwn(gameServer.config, key ?? ""))
                throw new CommandError(`Unknown option "${key ?? ""}"`);
            if (key.startsWith("border"))
                throw new CommandError("The borders cannot be changed in a running game");
            gameServer.config[key] = number(value, "The value");
            return `Set ${key} to ${gameServer.config[key]}`;
        },
    },
    color: {
        usage: "<player id> <red> <green> <blue>",
        run(gameServer, [id, ...rgb]) {
            const player = findPlayer(gameServer, id);
            const [r, g, b] = [0, 1, 2].map((i) => Math.max(0, Math.min(255, number(rgb[i], "A colour"))));
            player.setColor({ r, g, b });
            return `Changed the colour of ${player.name}`;
        },
    },
    food: {
        usage: "<x> <y> [mass]",
        run(gameServer, [x, y, mass = gameServer.config.foodMass]) {
            const food = new Food(gameServer.getNextNodeId(), null, position(x, y), number(mass, "The mass"));
            food.setColor(gameServer.getRandomColor());
            gameServer.addNode(food);
            return "Spawned 1 food cell";
        },
    },
    gamemode: {
        usage: "<id>",
        run(gameServer, [id]) {
            gameServer.changeGameMode(number(id, "The game mode"));
            return `Changed the game mode to ${gameServer.gameMode.name}`;
        },
    },
    kill: {
        usage: "<player id>",
        run(gameServer, [id]) {
            const player = findPlayer(gameServer, id);
            gameServer.removeCells(player);
            return `Killed ${player.name}`;
        },
    },
    killall: {
        run(gameServer) {
            const cells = [...gameServer.nodesPlayer];
            for (const cell of cells) gameServer.removeNode(cell);
            return `Removed ${cells.length} cells`;
        },
    },
    mass: {
        usage: "<player id> <mass>",
        run(gameServer, [id, mass]) {
            const player = findPlayer(gameServer, id);
            const value = Math.min(Math.max(number(mass, "The mass"), 9), gameServer.config.playerMaxMass);
            for (const cell of player.cells) cell.mass = value;
            return `Set the mass of ${player.name} to ${value}`;
        },
    },
    pause: {
        run(gameServer) {
            gameServer.run = !gameServer.run;
            return gameServer.run ? "Continued the game" : "Paused the game";
        },
    },
    playerlist: {
        run(gameServer) {
            const rows = [...gameServer.players].map((player) => {
                const alive = player.cells.length > 0;
                return {
                    id: player.pID,
                    ip: player.isBot ? "BOT" : player.address,
                    name: player.name,
                    state: player.spectate ? "spectating" : alive ? "playing" : "dead",
                    cells: player.cells.length,
                    score: alive ? player.updateScore() : 0,
                    position: `${Math.round(player.centerPos.x)}, ${Math.round(player.centerPos.y)}`,
                };
            });
            console.table(rows);
            return `${rows.length} players`;
        },
    },
    status: {
        run(gameServer) {
            const humans = gameServer.humanCount;
            const memory = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
            return [
                `Players: ${humans}/${gameServer.config.serverMaxConnections}, bots: ${gameServer.players.size - humans}`,
                `Nodes: ${gameServer.nodes.length}, time per tick: ${gameServer.tickTime.toFixed(2)} ms`,
                `Uptime: ${Math.round(process.uptime())} s, memory: ${memory} MB`,
                `Game mode: ${gameServer.gameMode.name}`,
            ].join("\n");
        },
    },
    tp: {
        usage: "<player id> <x> <y>",
        run(gameServer, [id, x, y]) {
            const player = findPlayer(gameServer, id);
            const target = position(x, y);
            for (const cell of player.cells) gameServer.moveNode(cell, target.x, target.y);
            return `Teleported ${player.name}`;
        },
    },
    unban: {
        usage: "<ip>",
        run(gameServer, [address]) {
            if (!gameServer.bannedAddresses.delete(address))
                throw new CommandError("That IP address is not banned");
            return `Unbanned ${address}`;
        },
    },
    virus: {
        usage: "<x> <y> [mass]",
        run(gameServer, [x, y, mass = gameServer.config.virusStartMass]) {
            const id = gameServer.getNextNodeId();
            gameServer.addNode(new Virus(id, null, position(x, y), number(mass, "The mass")));
            return "Spawned 1 virus";
        },
    },
};

const masterCommands = {
    all: {
        usage: "<command> (runs it on every game server)",
        async run(masterServer, [name, ...args]) {
            const results = [];
            for (const gameServer of masterServer.gameServers.values()) {
                results.push(
                    `${gameServer.getName()} ${await execute(gameCommands, gameServer, name, args)}`
                );
            }
            return results.join("\n");
        },
    },
    create: {
        usage: "[game mode]",
        async run(masterServer, [mode]) {
            const gameServer = await masterServer.createServer(mode && number(mode, "The game mode"));
            return `Created game server ${gameServer.id}`;
        },
    },
    remove: {
        usage: "<server id>",
        async run(masterServer, [id]) {
            const removed = await masterServer.removeServer(number(id, "The server id"));
            if (!removed) throw new CommandError("There is no such game server");
            return `Removed game server ${id}`;
        },
    },
    serverlist: {
        run(masterServer) {
            const servers = masterServer.listServers();
            console.table(servers);
            return `${servers.length} game servers`;
        },
    },
};

function describe(commands) {
    return Object.entries(commands)
        .map(([name, { usage = "" }]) => `  ${name} ${usage}`.trimEnd())
        .join("\n");
}

async function execute(commands, target, name = "", args = []) {
    const command = Object.hasOwn(commands, name) ? commands[name] : null;
    if (!command) return `Unknown command "${name}". Enter "help" for a list`;
    try {
        return await command.run(target, args);
    } catch (error) {
        if (error instanceof CommandError || error instanceof RangeError) return `${name}: ${error.message}`;
        throw error;
    }
}

/** Runs lines that were entered into the console. */
class Console {
    constructor(masterServer) {
        this.masterServer = masterServer;
        this.selectedId = masterServer.gameServers.keys().next().value ?? 0; // 0 = master server
    }

    get prompt() {
        return `<${this.selectedId}> `;
    }

    async run(line) {
        const [first = "", ...args] = line.trim().split(/\s+/);
        const name = first.toLowerCase();
        if (name === "") return "";

        if (name === "help") {
            return [
                "Game server commands:",
                describe(gameCommands),
                "Master server commands (select 0):",
                describe(masterCommands),
                "Everywhere:",
                "  select <server id> (0 = master server)",
                "  exit",
            ].join("\n");
        }
        if (name === "select") {
            const id = Number(args[0]);
            if (id !== 0 && !this.masterServer.gameServers.has(id)) return "There is no such game server";
            this.selectedId = id;
            return `Selected ${id === 0 ? "the master server" : `game server ${id}`}`;
        }

        const gameServer = this.masterServer.gameServers.get(this.selectedId);
        return gameServer
            ? execute(gameCommands, gameServer, name, args)
            : execute(masterCommands, this.masterServer, name, args);
    }
}

module.exports = { Console, gameCommands, masterCommands };
