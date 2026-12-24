"use strict";

const Cell = require("./Cell");

/** How far snow falls per tick. */
const SNOW_FALL_SPEED = 5;

class Food extends Cell {
    constructor(...args) {
        super(...args);
        this.cellType = Cell.TYPE.FOOD;
        this.size = super.getSize(); // The mass of food never changes
        this.isSnow = false; // Snow keeps falling for as long as it exists
    }

    getSize() {
        return this.size;
    }

    fall(gameServer) {
        const { borderTop, borderBottom } = gameServer.config;
        const y = this.position.y + SNOW_FALL_SPEED;
        gameServer.moveNode(this, this.position.x, y + this.size > borderBottom ? borderTop : y);
    }

    onAdd(gameServer) {
        gameServer.currentFood++;
        if (this.isSnow) gameServer.snow.add(this);
    }

    onRemove(gameServer) {
        gameServer.currentFood--;
        gameServer.snow.delete(this);
    }

    onConsume(consumer) {
        consumer.addMass(this.mass);
    }
}

module.exports = Food;
