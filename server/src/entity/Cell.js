"use strict";

const TWO_PI = Math.PI * 2;

/** Radius of the walls that moving (non player) cells bounce off. */
const BOUNCE_RADIUS = 40;

/** Base class of everything that lives on the map. */
class Cell {
    static TYPE = Object.freeze({ PLAYER: 0, FOOD: 1, VIRUS: 2, EJECTED: 3, HERO: 130, BRAIN: 131 });

    constructor(nodeId, owner, position, mass) {
        this.nodeId = nodeId;
        this.owner = owner; // PlayerTracker that owns this cell, or null
        this.color = { r: 0, g: 255, b: 0 };
        this.position = position;
        this.mass = mass;
        this.cellType = -1;
        this.spiked = false;
        this.killedBy = null; // Cell that ate this cell
        this.removed = false; // True once the cell has left the world
        this.changedAt = -1; // Last tick in which the cell moved or changed

        // Movement that is not controlled by a player
        this.moveEngineTicks = 0;
        this.moveEngineSpeed = 0;
        this.moveDecay = 0.75;
        this.angle = 0;

        // Bookkeeping of GameServer.nodes and SpatialGrid, so that removing a node is O(1)
        this.nodeIndex = -1;
        this.gridBucket = null;
        this.gridIndex = -1;
    }

    getName() {
        return this.owner ? this.owner.name : "";
    }

    setColor(color) {
        this.color = { r: color.r, g: color.g, b: color.b };
    }

    /** Radius, derived from the mass. */
    getSize() {
        return Math.ceil(Math.sqrt(100 * this.mass));
    }

    /** How far a cell has to be covered before it counts as eaten. */
    getEatingRange() {
        return 0;
    }

    addMass(mass) {
        this.mass = Math.min(this.mass + mass, this.owner.gameServer.config.playerMaxMass);
    }

    setMoveEngineData(speed, ticks, decay = 0.75) {
        this.moveEngineSpeed = speed;
        this.moveEngineTicks = ticks;
        this.moveDecay = decay;
    }

    /** True if the centre of the cell is inside the box. */
    isInside(box) {
        const { x, y } = this.position;
        return x >= box.leftX && x <= box.rightX && y >= box.topY && y <= box.bottomY;
    }

    isVisibleIn(box) {
        return this.isInside(box);
    }

    /** One step of the movement of ejected mass, shot viruses, split cells and snow. */
    calcMovePhys(gameServer) {
        const { borderLeft, borderRight, borderTop, borderBottom } = gameServer.config;
        let x = this.position.x + this.moveEngineSpeed * Math.sin(this.angle);
        let y = this.position.y + this.moveEngineSpeed * Math.cos(this.angle);

        this.moveEngineSpeed *= this.moveDecay;
        this.moveEngineTicks--;

        // Bounce off the borders: x moves with sin(angle), y with cos(angle)
        if (x < borderLeft + BOUNCE_RADIUS || x > borderRight - BOUNCE_RADIUS) {
            this.angle = TWO_PI - this.angle;
            x = Math.min(Math.max(x, borderLeft + BOUNCE_RADIUS), borderRight - BOUNCE_RADIUS);
        }
        if (y < borderTop + BOUNCE_RADIUS || y > borderBottom - BOUNCE_RADIUS) {
            this.angle = Math.PI - this.angle;
            y = Math.min(Math.max(y, borderTop + BOUNCE_RADIUS), borderBottom - BOUNCE_RADIUS);
        }

        gameServer.moveNode(this, x, y);
    }

    // Overridden by the different cell types

    /** Whether clients that already see this cell need an update this tick. */
    needsUpdate(tick) {
        return this.changedAt === tick;
    }

    /** Called when the cell is eaten. */
    onConsume(_consumer, _gameServer) {}

    /** Called when the cell enters the world. */
    onAdd(_gameServer) {}

    /** Called when the cell leaves the world. */
    onRemove(_gameServer) {}

    /** Called on every step of the move engine. Returns true if the cell is gone afterwards. */
    onAutoMove(_gameServer) {
        return false;
    }

    /** Called when the move engine is done with this cell. */
    onMoveDone(_gameServer) {}
}

module.exports = Cell;
