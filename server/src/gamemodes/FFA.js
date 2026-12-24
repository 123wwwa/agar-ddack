"use strict";

const Mode = require("./Mode");

class FFA extends Mode {
    constructor() {
        super();
        this.ID = 0;
        this.name = "Free For All";
        this.specByLeaderboard = true;
    }

    onPlayerSpawn(gameServer, player) {
        player.setColor(gameServer.getRandomColor());

        // Sometimes a piece of ejected mass turns into a player
        const { nodesEjected, config } = gameServer;
        if (nodesEjected.size > 0 && Math.random() < 0.1 && Math.random() * 100 < config.ejectSpawnPlayer) {
            const ejected = [...nodesEjected][Math.floor(Math.random() * nodesEjected.size)];
            gameServer.removeNode(ejected);
            player.setColor(ejected.color);
            gameServer.spawnPlayer(player, ejected.position);
            return;
        }
        gameServer.spawnPlayer(player);
    }

    getLeaderboard(gameServer) {
        return this.rankPlayers(gameServer);
    }
}

module.exports = FFA;
