"use strict";

const { ServerPacket } = require("@agarddack/shared");

/**
 * Base class of the game modes. A mode changes the rules by overriding these hooks; it must not
 * patch the game server or the entities, because several servers can run in the same process.
 */
class Mode {
    constructor() {
        this.ID = -1;
        this.name = "Blank";
        this.decayMod = 1; // Multiplier for the mass decay
        this.packetLB = ServerPacket.LEADERBOARD_FFA;
        this.haveTeams = false;
        this.specByLeaderboard = false; // Spectators watch the best players instead of anybody
        this.updatesAllNodes = false; // Send nodes that do not move, too (for changing colours)
        this.virusSplit = { maxSplitMass: 32, bigSplitThresholds: [300, 1200] };
    }

    /** Called when the server starts, or when it changes to this mode. */
    onServerInit(gameServer) {
        gameServer.run = true;
    }

    /** Called when the server changes to a different mode. */
    onChange(_gameServer) {}

    onTick(_gameServer) {}

    /** Called when somebody connects. */
    onPlayerInit(_player) {}

    /** Called when somebody wants to play. */
    onPlayerSpawn(gameServer, player) {
        player.setColor(gameServer.getRandomColor());
        gameServer.spawnPlayer(player);
    }

    pressQ(gameServer, player) {
        if (player.spectate) gameServer.switchSpectator(player);
    }

    pressW(gameServer, player) {
        gameServer.ejectMass(player);
    }

    pressSpace(gameServer, player) {
        gameServer.splitCells(player);
    }

    /** Called when a player cell enters the world. */
    onCellAdd(_cell) {}

    /** Called when a player cell leaves the world. */
    onCellRemove(_cell) {}

    /** Called when a player cell moves to (x, y). */
    onCellMove(_gameServer, _x, _y, _cell) {}

    /** Called for every new cell of a player that splits or eats a virus. */
    onCellSplit(_cell) {}

    /** Called after a player cell has eaten a virus. */
    onVirusEaten(_consumer) {}

    /** Called when ejected mass hits a virus. Return true to replace the default behaviour. */
    onVirusFed(_gameServer, _virus, _feeder) {
        return false;
    }

    /** The node that a piece of ejected mass feeds, if there is one close enough. */
    findFeedTarget(gameServer, ejected) {
        return gameServer.getNearestVirus(ejected);
    }

    /** Return false to forbid something that the rules of the game server would allow. */
    canEat(_cell, _node) {
        return true;
    }

    /** Return a colour to replace the default ones. */
    getRandomColor() {
        return null;
    }

    /** Content of the leaderboard, in the format that belongs to `packetLB`. */
    getLeaderboard(_gameServer) {
        return [];
    }

    // Helpers

    /** The heaviest players that are alive, best one first. */
    rankPlayers(gameServer, count = 10, filter = () => true) {
        return [...gameServer.players]
            .filter((player) => player.cells.length > 0 && filter(player))
            .sort((a, b) => b.updateScore() - a.updateScore())
            .slice(0, count);
    }

    /** Calls `callback` for the player cells that belong to somebody else and are close to `cell`. */
    forEachTouchingCell(gameServer, cell, callback) {
        const size = cell.getSize();
        for (const other of gameServer.nodesPlayer) {
            if (other.owner === cell.owner) continue;
            const minimum = size + other.getSize();
            const deltaX = other.position.x - cell.position.x;
            const deltaY = other.position.y - cell.position.y;
            if (deltaX * deltaX + deltaY * deltaY < minimum * minimum) callback(other);
        }
    }
}

module.exports = Mode;
