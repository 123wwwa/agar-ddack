"use strict";

const { Food, Virus } = require("../entity");
const Tournament = require("./Tournament");

const MAP_SIZE = 6400;

// prettier-ignore
const SPAWN_POINTS = [
    { x: 1600, y: 200 }, { x: 3200, y: 200 }, { x: 4800, y: 200 }, // Top
    { x: 200, y: 1600 }, { x: 200, y: 3200 }, { x: 200, y: 4800 }, // Left
    { x: 6200, y: 1600 }, { x: 6200, y: 3200 }, { x: 6200, y: 4800 }, // Right
    { x: 1600, y: 6200 }, { x: 3200, y: 6200 }, { x: 4800, y: 6200 }, // Bottom
];

/** Mass and position (as a part of the size of the map) of the food that is there from the start. */
// prettier-ignore
const START_FOOD = [
    [200, 0.5, 0.5], // Centre
    [80, 0.4, 0.6], [80, 0.6, 0.6], [80, 0.4, 0.4], [80, 0.6, 0.4],
    [50, 0.7, 0.5], [50, 0.3, 0.5], [50, 0.5, 0.7], [50, 0.5, 0.3],
    [30, 0.7, 0.625], [30, 0.625, 0.7], [30, 0.3, 0.4], [30, 0.4, 0.3],
    [30, 0.6, 0.3], [30, 0.7, 0.4], [30, 0.3, 0.6], [30, 0.4, 0.7],
];

// prettier-ignore
const START_VIRUSES = [
    [0.6, 0.5], [0.4, 0.5], [0.5, 0.4], [0.5, 0.6],
    [0.3, 0.3], [0.3, 0.7], [0.7, 0.3], [0.7, 0.7],
    [0.25, 0.6], [0.25, 0.4], [0.75, 0.6], [0.75, 0.4],
    [0.6, 0.25], [0.4, 0.25], [0.6, 0.75], [0.4, 0.75],
];

class HungerGames extends Tournament {
    constructor() {
        super();
        this.ID = 11;
        this.name = "Hunger Games";
        this.freeSpawnPoints = [];
    }

    getMaxContenders() {
        return SPAWN_POINTS.length;
    }

    configure(config) {
        super.configure(config);
        Object.assign(config, {
            playerDisconnectTime: 10, // Do not let people who leave stall the game
            borderLeft: 0,
            borderRight: MAP_SIZE,
            borderTop: 0,
            borderBottom: MAP_SIZE,
            // Food is scarce, but it is worth more
            spawnInterval: 20,
            foodSpawnAmount: 5,
            foodStartAmount: 100,
            foodMaxAmount: 200,
            foodMass: 2,
            virusMinAmount: 10,
            virusMaxAmount: 100,
            ejectSpawnPlayer: 0,
            serverBots: Math.min(config.serverBots, SPAWN_POINTS.length),
        });
    }

    onServerInit(gameServer) {
        super.onServerInit(gameServer);
        this.freeSpawnPoints = [...SPAWN_POINTS];

        const at = (x, y) => ({ x: x * MAP_SIZE, y: y * MAP_SIZE });
        for (const [mass, x, y] of START_FOOD) {
            const food = new Food(gameServer.getNextNodeId(), null, at(x, y), mass);
            food.setColor(gameServer.getRandomColor());
            gameServer.addNode(food);
        }
        for (const [x, y] of START_VIRUSES) {
            const mass = gameServer.config.virusStartMass;
            gameServer.addNode(new Virus(gameServer.getNextNodeId(), null, at(x, y), mass));
        }
    }

    getSpawnPosition() {
        const index = Math.floor(Math.random() * this.freeSpawnPoints.length);
        return this.freeSpawnPoints.splice(index, 1)[0];
    }
}

module.exports = HungerGames;
