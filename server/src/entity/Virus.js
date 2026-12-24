"use strict";

const Cell = require("./Cell");

class Virus extends Cell {
    constructor(...args) {
        super(...args);
        this.cellType = Cell.TYPE.VIRUS;
        this.spiked = true;
        this.fed = 0;
    }

    getEatingRange() {
        return this.getSize() * 0.4;
    }

    feed(feeder, gameServer) {
        if (gameServer.gameMode.onVirusFed(gameServer, this, feeder)) return;

        this.angle = feeder.angle; // Direction of the new virus if this one splits
        this.mass += feeder.mass;
        this.fed++;
        this.changedAt = gameServer.tickCount;
        gameServer.removeNode(feeder);

        if (this.fed >= gameServer.config.virusFeedAmount) {
            this.mass = gameServer.config.virusStartMass;
            this.fed = 0;
            gameServer.shootVirus(this);
        }
    }

    /** Blows the consumer up into many small cells. */
    onConsume(consumer, gameServer) {
        const client = consumer.owner;
        const { config, gameMode } = gameServer;
        const { maxSplitMass, bigSplitThresholds } = gameMode.virusSplit;

        const maxSplits = Math.floor(consumer.mass / 16) - 1;
        let splits = Math.min(config.playerMaxCells - client.cells.length, maxSplits);
        const splitMass = Math.min(consumer.mass / (splits + 1), maxSplitMass);

        consumer.addMass(this.mass);
        if (splits <= 0) return;

        // Big cells also lose some pieces of a quarter of their mass
        const endMass = consumer.mass - splits * splitMass;
        const bigSplits = Math.min(
            splits,
            bigSplitThresholds.filter((threshold) => endMass > threshold).length
        );
        splits -= bigSplits;

        for (let i = 1; i <= splits; i++) {
            gameServer.burstCell(consumer, (i * Math.PI * 2) / splits, splitMass, 150);
        }
        for (let i = 0; i < bigSplits; i++) {
            gameServer.burstCell(consumer, Math.random() * Math.PI * 2, consumer.mass / 4, 20);
        }

        consumer.startRecombineTimer(config.playerRecombineTime);
        gameMode.onVirusEaten(consumer);
    }

    onAdd(gameServer) {
        gameServer.nodesVirus.add(this);
    }

    onRemove(gameServer) {
        gameServer.nodesVirus.delete(this);
    }
}

module.exports = Virus;
