"use strict";

const { Cell, Food, Virus } = require("../entity");
const FFA = require("./FFA");

const MOTHER_CELL_MASS = 200;
const MOTHER_CELL_COLOR = { r: 205, g: 85, b: 100 };
const MOTHER_CELL_AMOUNT = 5;
const UPDATE_INTERVAL = 5; // Ticks
const SPAWN_INTERVAL = 100; // Ticks
const MAX_FOOD_PER_UPDATE = 10;

/** FFA with mother cells, which produce food, and with viruses that can be pushed around. */
class Experimental extends FFA {
    constructor() {
        super();
        this.ID = 2;
        this.name = "Experimental";
        this.motherCells = new Set();
    }

    onChange(gameServer) {
        for (const cell of this.motherCells) gameServer.removeNode(cell);
    }

    onVirusFed(gameServer, virus, feeder) {
        gameServer.removeNode(feeder);
        virus.angle = feeder.angle;
        virus.setMoveEngineData(30, 5);
        gameServer.setAsMovingNode(virus);
        return true;
    }

    onTick(gameServer) {
        if (gameServer.tickCount % UPDATE_INTERVAL === 0) {
            for (const cell of this.motherCells) cell.update(gameServer);
        }
        if (gameServer.tickCount % SPAWN_INTERVAL === 0 && this.motherCells.size < MOTHER_CELL_AMOUNT) {
            const position = gameServer.getRandomPosition();
            if (gameServer.isCovered(position)) return;
            gameServer.addNode(new MotherCell(this, gameServer.getNextNodeId(), position));
        }
    }
}

class MotherCell extends Virus {
    constructor(gameMode, nodeId, position) {
        super(nodeId, null, position, MOTHER_CELL_MASS);
        this.gameMode = gameMode;
        this.color = MOTHER_CELL_COLOR;
    }

    getEatingRange() {
        return this.getSize() * 0.5;
    }

    // Mother cells are not part of nodesVirus, so they cannot be fed

    onAdd() {
        this.gameMode.motherCells.add(this);
    }

    onRemove() {
        this.gameMode.motherCells.delete(this);
    }

    update(gameServer) {
        this.mass += 0.25;
        for (let i = 0; this.mass > MOTHER_CELL_MASS && i < MAX_FOOD_PER_UPDATE; i++) {
            if (gameServer.currentFood < gameServer.config.foodMaxAmount) this.spawnFood(gameServer);
            this.mass--;
        }
        this.eatNearby(gameServer);
        this.changedAt = gameServer.tickCount;
    }

    /** Eats players and ejected mass that are lighter and completely inside of the cell. */
    eatNearby(gameServer) {
        const size = this.getSize();
        const { x, y } = this.position;
        const prey = [];
        gameServer.grid.forEachIn(
            { leftX: x - size, rightX: x + size, topY: y - size, bottomY: y + size },
            (node) => {
                if (node === this || node.mass > this.mass * 0.9) return;
                if (node.cellType === Cell.TYPE.PLAYER) {
                    const range = size - node.getSize() / 2;
                    if (Math.abs(node.position.x - x) < range && Math.abs(node.position.y - y) < range)
                        prey.push(node);
                } else if (node.cellType === Cell.TYPE.EJECTED) {
                    prey.push(node);
                }
            }
        );
        for (const node of prey) {
            node.killedBy = this;
            gameServer.removeNode(node);
            this.mass += node.mass;
        }
    }

    spawnFood(gameServer) {
        const angle = Math.random() * Math.PI * 2;
        const size = this.getSize();
        const position = {
            x: this.position.x + size * Math.sin(angle),
            y: this.position.y + size * Math.cos(angle),
        };
        const food = new Food(gameServer.getNextNodeId(), null, position, gameServer.config.foodMass);
        food.setColor(gameServer.getRandomColor());
        food.angle = angle;
        food.setMoveEngineData(Math.random() * 10 + 22, 15);
        gameServer.addNode(food);
        gameServer.setAsMovingNode(food);
    }
}

module.exports = Experimental;
