"use strict";

const Cell = require("./Cell");

class EjectedMass extends Cell {
    constructor(...args) {
        super(...args);
        this.cellType = Cell.TYPE.EJECTED;
        this.size = super.getSize(); // The mass of an ejected cell never changes
    }

    getSize() {
        return this.size;
    }

    onAdd(gameServer) {
        gameServer.nodesEjected.add(this);
    }

    onRemove(gameServer) {
        gameServer.nodesEjected.delete(this);
    }

    onConsume(consumer) {
        consumer.addMass(this.mass);
    }

    /** Feeds a virus if there is one nearby. */
    onAutoMove(gameServer) {
        if (gameServer.nodesVirus.size >= gameServer.config.virusMaxAmount) return false;
        const target = gameServer.gameMode.findFeedTarget(gameServer, this);
        if (!target) return false;
        target.feed(this, gameServer);
        return true;
    }

    onMoveDone(gameServer) {
        this.onAutoMove(gameServer);
    }
}

module.exports = EjectedMass;
