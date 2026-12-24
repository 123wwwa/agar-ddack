"use strict";

const { ServerPacket } = require("@agarddack/shared");
const Mode = require("./Mode");

const Phase = Object.freeze({ WAITING: 0, PREPARING: 1, RUNNING: 2, ENDED: 3 });

/** Everybody starts at the same time, and the last player who is alive wins. */
class Tournament extends Mode {
    constructor() {
        super();
        this.ID = 10;
        this.name = "Tournament";
        this.packetLB = ServerPacket.LEADERBOARD_TEXT;
        this.phase = Phase.WAITING;
        this.contenders = new Set();
        this.winner = null;
        this.timer = 0; // Seconds
        this.originalConfig = null;
    }

    getMaxContenders(gameServer) {
        return gameServer.config.tourneyMaxPlayers;
    }

    onServerInit(gameServer) {
        if (!this.originalConfig) {
            this.originalConfig = { ...gameServer.config };
            this.configure(gameServer.config);
        }
        this.phase = Phase.WAITING;
        gameServer.removeAllNodes();
        this.contenders.clear();
        gameServer.bots.reset();
        gameServer.run = false;
        this.timer = gameServer.config.tourneyAutoFill;
    }

    configure(config) {
        config.playerDisconnectTime = 0;
        config.playerMinMassDecay = config.playerStartMass;
    }

    onChange(gameServer) {
        Object.assign(gameServer.config, this.originalConfig);
    }

    /** Position of a new contender. undefined means anywhere. */
    getSpawnPosition() {
        return undefined;
    }

    onPlayerSpawn(gameServer, player) {
        const maxContenders = this.getMaxContenders(gameServer);
        if (this.phase !== Phase.WAITING || this.contenders.size >= maxContenders) return;

        player.setColor(gameServer.getRandomColor());
        this.contenders.add(player);
        gameServer.spawnPlayer(player, this.getSpawnPosition());

        if (this.contenders.size === maxContenders) {
            this.phase = Phase.PREPARING;
            this.timer = gameServer.config.tourneyPrepTime;
        }
    }

    onCellRemove(cell) {
        const { owner } = cell;
        if (owner.cells.length > 0 || !this.contenders.delete(owner) || this.phase !== Phase.RUNNING) return;

        // The round also ends if there are no humans left who could watch it
        const humans = [...this.contenders].filter((player) => !player.isBot).length;
        if (this.contenders.size <= 1 || humans === 0) {
            const [survivor] = this.contenders;
            this.winner = survivor || owner;
            this.phase = Phase.ENDED;
            this.timer = owner.gameServer.config.tourneyEndTime;
        }
    }

    /** Called once per second. */
    getLeaderboard(gameServer) {
        const maxContenders = this.getMaxContenders(gameServer);
        switch (this.phase) {
            case Phase.WAITING:
                this.autoFill(gameServer, maxContenders);
                return ["Waiting for", "players: ", `${this.contenders.size}/${maxContenders}`];
            case Phase.PREPARING:
                if (this.timer-- <= 0) {
                    this.phase = Phase.RUNNING;
                    gameServer.run = true;
                }
                return ["Game starting in", String(Math.max(0, this.timer + 1)), "Good luck!"];
            case Phase.RUNNING:
                return ["Players Remaining", `${this.contenders.size}/${maxContenders}`];
            default: {
                const name = this.winner.getName();
                if (this.timer-- <= 0) this.restart(gameServer);
                return ["Congratulations", name, "for winning!"];
            }
        }
    }

    autoFill(gameServer, maxContenders) {
        const { tourneyAutoFill, tourneyAutoFillPlayers } = gameServer.config;
        if (tourneyAutoFill <= 0 || this.contenders.size < tourneyAutoFillPlayers) return;
        if (this.timer-- > 0) return;
        for (let i = this.contenders.size; i < maxContenders; i++) gameServer.bots.addBot();
    }

    restart(gameServer) {
        this.onServerInit(gameServer);
        for (let i = 0; i < gameServer.config.foodStartAmount; i++) gameServer.spawnFood();
        for (let i = 0; i < gameServer.config.serverBots; i++) gameServer.bots.addBot();
    }
}

module.exports = Tournament;
