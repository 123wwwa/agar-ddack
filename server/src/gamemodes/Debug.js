"use strict";

const packets = require("../packet");
const FFA = require("./FFA");

/** FFA in which ejecting mass draws a line to the mouse and logs what the server knows about it. */
class Debug extends FFA {
    constructor() {
        super();
        this.ID = 21;
        this.name = "Debug Mode";
        this.specByLeaderboard = false;
    }

    pressW(gameServer, player) {
        const [cell] = player.cells;
        if (!cell) return;
        const virus = gameServer.getNearestVirus(cell, 5000);
        console.log(`${gameServer.getName()} Debug:`, {
            position: cell.position,
            mouse: player.mouse,
            mass: cell.mass,
            speed: cell.getSpeed(),
            nearestVirus: virus && virus.position,
        });
        player.send(packets.drawLine(player.mouse.x, player.mouse.y));
    }
}

module.exports = Debug;
