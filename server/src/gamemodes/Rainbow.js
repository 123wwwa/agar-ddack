"use strict";

const FFA = require("./FFA");

/** Degrees of the colour wheel per tick. */
const SPEED = 12;

const COLORS = Array.from({ length: 360 / SPEED }, (_, i) => {
    const channel = (offset) => {
        const k = (offset + (i * SPEED) / 60) % 6;
        return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1))));
    };
    return { r: channel(5), g: channel(3), b: channel(1) };
});

/** FFA in which everything changes its colour all the time. */
class Rainbow extends FFA {
    constructor() {
        super();
        this.ID = 20;
        this.name = "Rainbow FFA";
        this.updatesAllNodes = true;
    }

    onTick(gameServer) {
        for (const node of gameServer.nodes) {
            node.color = COLORS[(node.nodeId + gameServer.tickCount) % COLORS.length];
        }
    }
}

module.exports = Rainbow;
