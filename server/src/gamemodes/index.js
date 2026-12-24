"use strict";

const FFA = require("./FFA");
const Teams = require("./Teams");
const Experimental = require("./Experimental");
const Tournament = require("./Tournament");
const HungerGames = require("./HungerGames");
const Zombie = require("./Zombie");
const TeamZ = require("./TeamZ");
const Rainbow = require("./Rainbow");
const Debug = require("./Debug");

const MODES = new Map([
    [0, FFA],
    [1, Teams],
    [2, Experimental],
    [10, Tournament],
    [11, HungerGames],
    [12, Zombie],
    [13, TeamZ],
    [20, Rainbow],
    [21, Debug],
]);

function createGameMode(id) {
    const GameMode = MODES.get(id);
    if (!GameMode)
        throw new RangeError(`Unknown game mode ${id}. Known modes: ${[...MODES.keys()].join(", ")}`);
    return new GameMode();
}

module.exports = { createGameMode, GAME_MODE_IDS: [...MODES.keys()] };
