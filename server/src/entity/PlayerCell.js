"use strict";

const Cell = require("./Cell");

/** Cells below this mass are only visible once their centre is on screen. */
const SMALL_CELL_MASS = 150;

class PlayerCell extends Cell {
    constructor(...args) {
        super(...args);
        this.cellType = Cell.TYPE.PLAYER;
        this.recombineTicks = 0; // Seconds until the cell can merge with the other cells of its owner
        this.ignoreCollision = false; // True while the pieces of a burst cell fly apart
        this.speedMultiplier = 1;
    }

    /** Distance per tick. Heavier cells are slower. */
    getSpeed() {
        return 56.25 * Math.pow(this.mass, -1 / 4.5) * this.speedMultiplier;
    }

    getEatingRange() {
        return this.getSize() * 0.4;
    }

    isVisibleIn(box) {
        if (this.mass < SMALL_CELL_MASS) return this.isInside(box);
        const size = this.getSize();
        const { x, y } = this.position;
        return x + size > box.leftX && x - size < box.rightX && y + size > box.topY && y - size < box.bottomY;
    }

    needsUpdate() {
        return true; // Player cells move or lose mass all the time
    }

    startRecombineTimer(seconds) {
        this.recombineTicks = seconds + Math.floor(0.02 * this.mass);
    }

    /** Moves towards the mouse of the owner and pushes the cells that are in the way. */
    moveTo(targetX, targetY, gameServer) {
        const deltaX = targetX - this.position.x;
        const deltaY = targetY - this.position.y;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const speed = Math.min(this.getSpeed(), distance);
        let x = this.position.x;
        let y = this.position.y;
        if (distance > 0) {
            x += (speed * deltaX) / distance;
            y += (speed * deltaY) / distance;
        }

        if (!this.ignoreCollision) {
            for (const cell of this.owner.cells) {
                // Cells that are allowed to merge do not push each other
                if (cell === this || (cell.recombineTicks <= 0 && this.recombineTicks <= 0)) continue;
                this.pushAway(cell, x, y, 5, gameServer);
            }
        }

        gameServer.gameMode.onCellMove(gameServer, x, y, this);
        if (!this.removed) gameServer.moveNode(this, x, y);
    }

    /**
     * Pushes `other` out of this cell, as seen from the new position (x, y).
     * Returns true if the two cells were touching.
     */
    pushAway(other, x, y, margin, gameServer) {
        const minimum = this.getSize() + other.getSize();
        const deltaX = other.position.x - this.position.x;
        const deltaY = other.position.y - this.position.y;
        const squared = deltaX * deltaX + deltaY * deltaY;
        if (squared >= minimum * minimum) return false;

        const move = minimum - Math.sqrt(squared) + margin;
        const angle = Math.atan2(other.position.x - x, other.position.y - y);
        gameServer.moveNode(
            other,
            other.position.x + move * Math.sin(angle),
            other.position.y + move * Math.cos(angle)
        );
        return true;
    }

    onAdd(gameServer) {
        gameServer.nodesPlayer.add(this);
        gameServer.gameMode.onCellAdd(this);
    }

    onRemove(gameServer) {
        const index = this.owner.cells.indexOf(this);
        if (index !== -1) this.owner.cells.splice(index, 1);
        gameServer.nodesPlayer.delete(this);
        gameServer.gameMode.onCellRemove(this);
    }

    onConsume(consumer) {
        consumer.addMass(this.mass);
    }

    onMoveDone() {
        this.ignoreCollision = false;
    }
}

module.exports = PlayerCell;
