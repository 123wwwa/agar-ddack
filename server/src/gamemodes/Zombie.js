"use strict";

const Mode = require("./Mode");

const ZOMBIE_TEAM = 0;
const ZOMBIE_COLOR = { r: 223, g: 223, b: 223 };

/** One player starts as a zombie. Everybody who touches a zombie becomes one. */
class Zombie extends Mode {
    constructor() {
        super();
        this.ID = 12;
        this.name = "Zombie FFA";
        this.haveTeams = true;
    }

    onServerInit(gameServer) {
        super.onServerInit(gameServer);
        for (const player of gameServer.players) player.team = player.pID;
    }

    hasZombies(gameServer) {
        for (const cell of gameServer.nodesPlayer) if (cell.owner.getTeam() === ZOMBIE_TEAM) return true;
        return false;
    }

    makeZombie(player) {
        player.team = ZOMBIE_TEAM;
        player.setColor(ZOMBIE_COLOR);
    }

    onPlayerSpawn(gameServer, player) {
        if (this.hasZombies(gameServer)) {
            // A team of their own, so that the living can still fight each other
            player.team = player.pID;
            player.setColor(gameServer.getRandomColor());
        } else {
            this.makeZombie(player);
        }
        gameServer.spawnPlayer(player);
    }

    onCellMove(gameServer, x, y, cell) {
        this.forEachTouchingCell(gameServer, cell, (other) => {
            const team = cell.owner.getTeam();
            const otherTeam = other.owner.getTeam();
            if (team !== ZOMBIE_TEAM && otherTeam !== ZOMBIE_TEAM) return;
            if (team !== ZOMBIE_TEAM) this.makeZombie(cell.owner);
            if (otherTeam !== ZOMBIE_TEAM) this.makeZombie(other.owner);
            cell.pushAway(other, x, y, 0, gameServer);
        });
    }

    getLeaderboard(gameServer) {
        return this.rankPlayers(gameServer, 10, (player) => player.team !== ZOMBIE_TEAM);
    }
}

module.exports = Zombie;
