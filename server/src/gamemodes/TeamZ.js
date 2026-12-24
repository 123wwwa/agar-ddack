"use strict";

const { ServerPacket } = require("@agarddack/shared");
const { Cell } = require("../entity");
const Mode = require("./Mode");

const State = Object.freeze({ WAITING: 0, STARTING: 1, RUNNING: 2 });
const Team = Object.freeze({ ZOMBIE: 0, HUMAN: 1 });

const MIN_PLAYERS = 2;

// Durations in ticks (20 ticks = 1 second)
const GAME_DURATION = 18000;
const WARM_UP_DURATION = 600;
const INFECTION_DURATION = 200; // Time until somebody who was touched by a zombie becomes one
const HERO_DURATION = 1000;
const BRAIN_DURATION = 200;
const HERO_SPAWN_INTERVAL = 600;
const BRAIN_SPAWN_INTERVAL = 1200;

const MAX_HEROES = 4;
const DRUG_MASS = 60;
const SPAWN_ATTEMPTS = 10;
const FEED_RADIUS = 100;

const LOBBY_COLOR = { r: 155, g: 48, b: 255 };
const HERO_COLOR = { r: 255, g: 255, b: 7 };
const BRAIN_COLOR = { r: 255, g: 7, b: 255 };
const INFECTED_COLOR = { r: 75, g: 75, b: 75 };

const ZOMBIE_SHADE = { min: 50, max: 225, step: 5 };

const formatTime = (ticks) => {
    const seconds = Math.floor(ticks / 20);
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
};

/**
 * Humans against zombies. A human who is touched by a zombie becomes a zombie after a while, unless
 * a HERO cell cures the infection. HERO also protects healthy humans, and BRAIN makes zombies fast.
 */
class TeamZ extends Mode {
    constructor() {
        super();
        this.ID = 13;
        this.name = "Zombie Team";
        this.packetLB = ServerPacket.LEADERBOARD_TEXT;
        this.haveTeams = true;
        this.virusSplit = { maxSplitMass: 36, bigSplitThresholds: [300, 1200, 3000] };

        this.state = State.WAITING;
        this.winner = null;
        this.gameTimer = 0;
        this.effects = new Map(); // PlayerTracker -> what is currently going on with a living player
        this.heroes = new Set();
        this.brains = new Set();
        this.heroTimer = 0;
        this.brainTimer = 0;
    }

    playersOf(team) {
        const isZombie = team === Team.ZOMBIE;
        return [...this.effects.keys()].filter((player) => (player.team === Team.ZOMBIE) === isZombie);
    }

    // Players

    onServerInit(gameServer) {
        super.onServerInit(gameServer);
        for (const player of gameServer.players) if (player.cells.length > 0) this.join(player);
    }

    onChange(gameServer) {
        for (const cell of [...this.heroes, ...this.brains]) gameServer.removeNode(cell);
        for (const player of this.effects.keys()) this.setSpeed(player, 1);
        this.effects.clear();
    }

    join(player) {
        this.effects.set(player, {
            infected: 0,
            cured: false,
            hero: 0,
            brain: 0,
            blink: 0,
            shade: 0,
            shadeStep: 0,
        });
        if (this.state === State.RUNNING) {
            this.makeZombie(player);
        } else {
            player.team = Team.HUMAN;
            player.setColor(LOBBY_COLOR);
        }
    }

    onCellAdd(cell) {
        if (!this.effects.has(cell.owner)) this.join(cell.owner);
    }

    onCellRemove(cell) {
        if (cell.owner.cells.length === 0) this.effects.delete(cell.owner);
    }

    makeZombie(player) {
        const effects = this.effects.get(player);
        player.team = Team.ZOMBIE;
        effects.infected = 0;
        effects.shade =
            ZOMBIE_SHADE.min + Math.floor(Math.random() * (ZOMBIE_SHADE.max - ZOMBIE_SHADE.min + 1));
        effects.shadeStep = ZOMBIE_SHADE.step;
    }

    setSpeed(player, multiplier) {
        for (const cell of player.cells) cell.speedMultiplier = multiplier;
    }

    /** Changes the colour of the cells, but not the one that the player gets back afterwards. */
    paint(player, color) {
        for (const cell of player.cells) cell.setColor(color);
    }

    // Course of the game

    startGame(gameServer) {
        const humans = [...this.effects.keys()];
        for (const player of humans) {
            Object.assign(this.effects.get(player), { infected: 0, cured: false, hero: 0, brain: 0 });
            player.team = player.pID + Team.HUMAN; // Humans can eat each other, so everybody gets a team
            player.setColor(gameServer.getRandomColor());
            this.setSpeed(player, 1);
            for (const cell of player.cells) cell.mass = gameServer.config.playerStartMass;
        }
        this.makeZombie(humans[Math.floor(Math.random() * humans.length)]);

        this.winner = null;
        this.state = State.RUNNING;
        this.gameTimer = GAME_DURATION;
    }

    endGame(winner) {
        this.winner = winner;
        this.state = State.WAITING;
        this.heroTimer = 0;
        this.brainTimer = 0;
        for (const [player, effects] of this.effects) {
            Object.assign(effects, { infected: 0, cured: false, hero: 0, brain: 0 });
            player.team = Team.HUMAN;
            player.setColor(LOBBY_COLOR);
            this.setSpeed(player, 1);
        }
    }

    onTick(gameServer) {
        this.updateState(gameServer);
        for (const [player, effects] of this.effects) {
            if (player.team === Team.ZOMBIE) this.updateZombie(player, effects);
            else if (effects.infected > 0) this.updateInfected(player, effects);
            else if (effects.hero > 0) this.updateHero(player, effects);
        }

        if (++this.heroTimer >= HERO_SPAWN_INTERVAL) {
            this.heroTimer = 0;
            if (this.heroes.size < MAX_HEROES) this.spawnDrug(gameServer, Hero);
        }
        if (++this.brainTimer >= BRAIN_SPAWN_INTERVAL) {
            this.brainTimer = 0;
            if (this.brains.size < this.playersOf(Team.HUMAN).length) this.spawnDrug(gameServer, Brain);
        }
    }

    updateState(gameServer) {
        switch (this.state) {
            case State.WAITING:
                if (this.effects.size >= MIN_PLAYERS) {
                    this.state = State.STARTING;
                    this.gameTimer = WARM_UP_DURATION;
                }
                break;
            case State.STARTING:
                if (--this.gameTimer > 0) break;
                if (this.effects.size >= MIN_PLAYERS) this.startGame(gameServer);
                else this.state = State.WAITING;
                break;
            case State.RUNNING:
                if (--this.gameTimer <= 0 || this.playersOf(Team.ZOMBIE).length === 0)
                    this.endGame(Team.HUMAN);
                else if (this.playersOf(Team.HUMAN).length === 0) this.endGame(Team.ZOMBIE);
        }
    }

    updateZombie(player, effects) {
        const shade = effects.shade + effects.shadeStep;
        if (shade <= ZOMBIE_SHADE.min || shade >= ZOMBIE_SHADE.max) effects.shadeStep *= -1;
        effects.shade = Math.min(Math.max(shade, ZOMBIE_SHADE.min), ZOMBIE_SHADE.max);

        if (effects.brain > 0 && --effects.brain === 0) this.setSpeed(player, 1);
        const green = effects.brain > 0 ? 7 : effects.shade; // Pink while a brain has an effect, else grey
        player.setColor({ r: effects.shade, g: green, b: effects.shade });
    }

    updateInfected(player, effects) {
        if (--effects.infected > 0) {
            effects.blink = (effects.blink + 1) % 20;
            if (effects.blink === 0) this.paint(player, player.color);
            else if (effects.blink === 10) this.paint(player, effects.cured ? HERO_COLOR : INFECTED_COLOR);
            return;
        }
        this.setSpeed(player, 1);
        if (effects.cured) {
            effects.cured = false;
            this.paint(player, player.color);
        } else {
            this.makeZombie(player);
        }
    }

    updateHero(player, effects) {
        if (--effects.hero === 0) {
            this.paint(player, player.color);
            return;
        }
        effects.shade = (effects.shade + 5) % 400;
        this.paint(player, { r: 255, g: 255, b: effects.shade <= 200 ? effects.shade : 400 - effects.shade });
    }

    // Rules

    canEat(cell, node) {
        if (this.state !== State.RUNNING) return false;
        const isZombie = cell.owner.team === Team.ZOMBIE;
        return node.cellType !== (isZombie ? Cell.TYPE.HERO : Cell.TYPE.BRAIN);
    }

    onCellMove(gameServer, x, y, cell) {
        const { owner } = cell;
        this.forEachTouchingCell(gameServer, cell, (other) => {
            if (this.effects.get(owner)?.hero > 0 || this.effects.get(other.owner)?.hero > 0) return;
            const isZombie = owner.team === Team.ZOMBIE;
            const isOtherZombie = other.owner.team === Team.ZOMBIE;
            if (!isZombie && !isOtherZombie) return;
            if (isZombie !== isOtherZombie) this.infect(isZombie ? other.owner : owner);
            cell.pushAway(other, x, y, 0, gameServer);
        });
    }

    infect(player) {
        const effects = this.effects.get(player);
        if (!effects || effects.infected > 0) return;
        effects.infected = INFECTION_DURATION;
        effects.blink = 0;
        this.setSpeed(player, 2);
    }

    onCellSplit(cell) {
        const effects = this.effects.get(cell.owner);
        if (!effects) return;
        if (effects.brain > 0 || effects.infected > 0) cell.speedMultiplier = 2;
        else if (effects.hero > 0) cell.recombineTicks = 2; // Has to stay above 0 until the cell has stopped
    }

    onVirusEaten(consumer) {
        if (this.effects.get(consumer.owner)?.hero > 0) consumer.recombineTicks = 0;
    }

    onHeroEaten(player) {
        const effects = this.effects.get(player);
        if (effects.infected > 0) {
            effects.cured = true;
            return;
        }
        effects.hero = HERO_DURATION;
        effects.shade = 0;
        for (const cell of player.cells) cell.recombineTicks = 0;
    }

    onBrainEaten(player) {
        this.effects.get(player).brain = BRAIN_DURATION;
        this.setSpeed(player, 2);
    }

    findFeedTarget(gameServer, ejected) {
        const { x, y } = ejected.position;
        for (const drug of [...this.heroes, ...this.brains]) {
            if (
                Math.abs(drug.position.x - x) <= FEED_RADIUS &&
                Math.abs(drug.position.y - y) <= FEED_RADIUS
            ) {
                return drug;
            }
        }
        return super.findFeedTarget(gameServer, ejected);
    }

    spawnDrug(gameServer, Drug) {
        for (let i = 0; i < SPAWN_ATTEMPTS; i++) {
            const position = gameServer.getRandomPosition();
            if (gameServer.isCovered(position)) continue;
            gameServer.addNode(new Drug(this, gameServer.getNextNodeId(), position));
            return;
        }
    }

    /** One full component, one empty component and one random component, in random order. */
    getRandomColor() {
        const color = [255, 7, Math.floor(Math.random() * 256)];
        const [r] = color.splice(Math.floor(Math.random() * 3), 1);
        const [g] = color.splice(Math.floor(Math.random() * 2), 1);
        return { r, g, b: color[0] };
    }

    getLeaderboard(gameServer) {
        const lines = [];
        if (this.winner !== null) {
            lines.push(this.winner === Team.ZOMBIE ? "ZOMBIE WINS" : "HUMAN WINS", "_______________");
        }
        switch (this.state) {
            case State.WAITING:
                lines.push("WAITING FOR", "PLAYERS...", `${this.effects.size}/${MIN_PLAYERS}`);
                break;
            case State.STARTING:
                lines.push("GAME STARTS IN:", formatTime(this.gameTimer));
                break;
            default: {
                const survivors = this.rankPlayers(gameServer, 6, (player) => player.team !== Team.ZOMBIE);
                lines.push(
                    formatTime(this.gameTimer),
                    `HUMAN: ${this.playersOf(Team.HUMAN).length}`,
                    `ZOMBIE: ${this.playersOf(Team.ZOMBIE).length}`,
                    "_______________",
                    ...survivors.map((player) => player.getName())
                );
            }
        }
        return lines.slice(0, 10);
    }
}

/** Something that changes the player who eats it. Ejected mass pushes it around. */
class Drug extends Cell {
    constructor(gameMode, nodeId, position, cellType, color) {
        super(nodeId, null, position, DRUG_MASS);
        this.gameMode = gameMode;
        this.cellType = cellType;
        this.color = color;
    }

    feed(feeder, gameServer) {
        gameServer.removeNode(feeder);
        this.angle = feeder.angle;
        this.setMoveEngineData(60, 5);
        gameServer.setAsMovingNode(this);
    }
}

class Hero extends Drug {
    constructor(gameMode, nodeId, position) {
        super(gameMode, nodeId, position, Cell.TYPE.HERO, HERO_COLOR);
    }

    getName() {
        return "HERO";
    }

    onAdd() {
        this.gameMode.heroes.add(this);
    }

    onRemove() {
        this.gameMode.heroes.delete(this);
    }

    onConsume(consumer) {
        consumer.addMass(this.mass);
        this.gameMode.onHeroEaten(consumer.owner);
    }
}

class Brain extends Drug {
    constructor(gameMode, nodeId, position) {
        super(gameMode, nodeId, position, Cell.TYPE.BRAIN, BRAIN_COLOR);
    }

    getName() {
        return "BRAIN";
    }

    onAdd() {
        this.gameMode.brains.add(this);
    }

    onRemove() {
        this.gameMode.brains.delete(this);
    }

    onConsume(consumer) {
        consumer.addMass(this.mass);
        this.gameMode.onBrainEaten(consumer.owner);
    }
}

module.exports = TeamZ;
