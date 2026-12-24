"use strict";

const PlayerTracker = require("../PlayerTracker");
const { Cell } = require("../entity");

const State = Object.freeze({ WANDER: 0, FORAGE: 1, FLEE: 2, HUNT: 3, SHOOT_VIRUS: 4 });

const THINK_INTERVAL = 10; // Ticks between two decisions
const DANGER_DISTANCE = 300;
const VIRUS_RANGE = 500;
const AIM_TOLERANCE = 0.25; // Radians

const manhattan = (a, b) => Math.abs(a.position.x - b.position.x) + Math.abs(a.position.y - b.position.y);
const angleFrom = (a, b) => Math.atan2(a.position.x - b.position.x, a.position.y - b.position.y);
const heaviest = (cells) => cells.reduce((best, cell) => (cell.mass > best.mass ? cell : best));

/** Difference between two angles, between 0 and PI. */
const angleBetween = (a, b) => {
    const difference = Math.abs(a - b) % (Math.PI * 2);
    return Math.min(difference, Math.PI * 2 - difference);
};

class BotPlayer extends PlayerTracker {
    constructor(gameServer) {
        super(gameServer);
        this.isBot = true;
        this.state = State.WANDER;
        this.target = null;
        this.targetVirus = null;
        // Bots that join together should not all think in the same tick
        this.viewTimer = Math.floor(Math.random() * THINK_INTERVAL);
        this.clearSurroundings();
    }

    clearSurroundings() {
        this.predators = []; // Cells that are a danger right now
        this.threats = []; // Cells that this bot cannot eat
        this.prey = [];
        this.food = [];
        this.viruses = [];
        this.isCornered = false;
    }

    // Bots do not have a client that needs to know about every change

    onNodeAdded() {}

    onNodeRemoved(node) {
        this.visibleNodes.delete(node);
    }

    getSightRange() {
        return 1000 + (this.cells.length > 0 ? this.cells[0].getSize() * 2.5 : 0);
    }

    update() {
        const { gameServer } = this;
        if (!gameServer.run || this.viewTimer-- > 0) return;
        this.viewTimer = THINK_INTERVAL;

        if (this.cells.length === 0) {
            gameServer.spawn(this, this.name);
            if (this.cells.length === 0) {
                gameServer.players.delete(this); // The game mode does not let it in anymore
                return;
            }
        }

        this.visibleNodes = this.calcVisibleNodes();
        const cell = this.cells.reduce((smallest, other) => (other.mass < smallest.mass ? other : smallest));
        this.lookAround(cell);

        const state = this.chooseState(cell);
        if (state !== this.state && state !== State.SHOOT_VIRUS) this.target = null;
        this.state = state;
        this.act(cell);
        this.recombine();
    }

    lookAround(cell) {
        this.clearSurroundings();
        const { haveTeams } = this.gameServer.gameMode;
        for (const node of this.visibleNodes) {
            if (node.owner === this) continue;
            switch (node.cellType) {
                case Cell.TYPE.PLAYER:
                    if (haveTeams && node.owner.team === this.team) break;
                    if (cell.mass > node.mass * 1.25) this.prey.push(node);
                    else this.judgeThreat(cell, node);
                    break;
                case Cell.TYPE.FOOD:
                    this.food.push(node);
                    break;
                case Cell.TYPE.VIRUS:
                    this.viruses.push(node);
                    break;
                case Cell.TYPE.EJECTED:
                    if (cell.mass > 20) this.food.push(node);
            }
        }
    }

    judgeThreat(cell, node) {
        this.threats.push(node);
        if (node.mass <= cell.mass * 1.25) return;
        const distance = manhattan(cell, node) - cell.getSize() - node.getSize();
        if (distance >= DANGER_DISTANCE) return;
        this.predators.push(node);
        if (this.cells.length === 1 && distance < 0) this.isCornered = true;
    }

    chooseState(cell) {
        if (this.state === State.SHOOT_VIRUS) return State.SHOOT_VIRUS;
        if (this.predators.length === 0) {
            if (this.prey.length > 0) return State.HUNT;
            return this.food.length > 0 ? State.FORAGE : State.WANDER;
        }
        // A big cell can shoot a virus at a threat instead of running away
        if (this.cells.length === 1 && cell.mass > 180) {
            const target = heaviest(this.threats);
            const range = VIRUS_RANGE + target.getSize() + 100;
            const virus = this.viruses.find((node) => manhattan(target, node) < range);
            if (virus) {
                this.target = target;
                this.targetVirus = virus;
                return State.SHOOT_VIRUS;
            }
        }
        return State.FLEE;
    }

    act(cell) {
        switch (this.state) {
            case State.WANDER:
                return this.wander();
            case State.FORAGE:
                return this.forage(cell);
            case State.FLEE:
                return this.flee(cell);
            case State.HUNT:
                return this.hunt(cell);
            case State.SHOOT_VIRUS:
                return this.shootVirus(cell);
        }
    }

    moveTo({ x, y }) {
        this.mouse = { x, y };
    }

    wander() {
        const arrived =
            Math.abs(this.centerPos.x - this.mouse.x) < 1 && Math.abs(this.centerPos.y - this.mouse.y) < 1;
        if (arrived) this.moveTo(this.gameServer.getRandomPosition());
    }

    forage(cell) {
        if (!this.visibleNodes.has(this.target)) {
            this.target = this.food.reduce((nearest, food) =>
                manhattan(cell, food) < manhattan(cell, nearest) ? food : nearest
            );
        }
        this.moveTo(this.target.position);
    }

    flee(cell) {
        const { length } = this.predators;
        const x = this.predators.reduce((sum, node) => sum + node.position.x, 0) / length;
        const y = this.predators.reduce((sum, node) => sum + node.position.y, 0) / length;
        const angle = Math.atan2(cell.position.x - x, cell.position.y - y);
        this.moveTo({
            x: cell.position.x + 500 * Math.sin(angle),
            y: cell.position.y + 500 * Math.cos(angle),
        });

        if (cell.mass < 250) cell.mass++; // Bots are bad at this game, so they cheat a little
        if (this.isCornered) this.gameServer.splitCells(this);
    }

    hunt(cell) {
        if (!this.visibleNodes.has(this.target) || cell.mass < this.target.mass * 1.25) {
            this.target = this.prey[Math.floor(Math.random() * this.prey.length)];
        }
        const { target } = this;
        this.moveTo(target.position);

        if (this.cells.length > 1 || cell.mass <= target.mass * 2.5) return;
        const reach = cell.getSpeed() * 20 + cell.getSize() * 1.75;
        const distance = Math.hypot(target.position.x - cell.position.x, target.position.y - cell.position.y);
        // Do not split if somebody could eat the halves
        const isDangerous = this.threats.some((threat) => threat.mass > (1.25 * cell.mass) / 2);
        if (distance <= reach && !isDangerous) this.gameServer.splitCells(this);
    }

    shootVirus(cell) {
        const { target, targetVirus } = this;
        const isPossible =
            this.cells.length === 1 &&
            this.visibleNodes.has(target) &&
            this.visibleNodes.has(targetVirus) &&
            manhattan(targetVirus, target) - target.getSize() - 100 <= VIRUS_RANGE;
        if (!isPossible) {
            this.state = State.WANDER;
            this.target = null;
            return;
        }

        // The virus has to be between this bot and the target
        const wantedAngle = angleFrom(targetVirus, target);
        if (angleBetween(angleFrom(cell, targetVirus), wantedAngle) > AIM_TOLERANCE) {
            const distance = 350 + cell.getSize();
            this.moveTo({
                x: targetVirus.position.x + distance * Math.sin(wantedAngle),
                y: targetVirus.position.y + distance * Math.cos(wantedAngle),
            });
            return;
        }
        this.moveTo(targetVirus.position);
        for (let i = 0; i < this.gameServer.config.virusFeedAmount; i++) this.gameServer.ejectMass(this);
        this.moveTo(cell.position);
        this.state = State.WANDER;
        this.target = null;
    }

    /** Moves the cells towards each other once they can merge. */
    recombine() {
        if (this.state === State.FLEE) return;
        if (this.cells.filter((cell) => cell.recombineTicks <= 0).length >= 2) this.moveTo(this.centerPos);
    }
}

module.exports = BotPlayer;
