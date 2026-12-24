"use strict";

const { ServerPacket, TEAM_COLORS } = require("@agarddack/shared");
const Mode = require("./Mode");

/** Random part of the colour components, so that team mates can be told apart. */
const COLOR_FUZZINESS = 32;

class Teams extends Mode {
    constructor() {
        super();
        this.ID = 1;
        this.name = "Teams";
        this.decayMod = 1.5;
        this.packetLB = ServerPacket.LEADERBOARD_TEAMS;
        this.haveTeams = true;
    }

    getTeamColor(team) {
        const fuzz = (component) => component + Math.floor(Math.random() * COLOR_FUZZINESS);
        const { r, g, b } = TEAM_COLORS[team];
        return { r: fuzz(r), g: fuzz(g), b: fuzz(b) };
    }

    onServerInit(gameServer) {
        super.onServerInit(gameServer);
        // Players who were already there when the mode changed
        for (const player of gameServer.players) {
            this.onPlayerInit(player);
            player.setColor(this.getTeamColor(player.team));
        }
    }

    onPlayerInit(player) {
        player.team = Math.floor(Math.random() * TEAM_COLORS.length);
    }

    onPlayerSpawn(gameServer, player) {
        player.setColor(this.getTeamColor(player.team));
        gameServer.spawnPlayer(player);
    }

    /** Team mates push each other instead of overlapping. */
    onCellMove(gameServer, x, y, cell) {
        const team = cell.owner.getTeam();
        this.forEachTouchingCell(gameServer, cell, (other) => {
            if (other.owner.getTeam() === team) cell.pushAway(other, x, y, 0, gameServer);
        });
    }

    /** Share of the mass that every team has. */
    getLeaderboard(gameServer) {
        const mass = TEAM_COLORS.map(() => 0);
        for (const cell of gameServer.nodesPlayer) mass[cell.owner.getTeam()] += cell.mass;
        const total = mass.reduce((sum, value) => sum + value, 0);
        return total > 0 ? mass.map((value) => value / total) : [];
    }
}

module.exports = Teams;
