"use strict";

const http = require("node:http");
const https = require("node:https");
const { performance } = require("node:perf_hooks");
const { WebSocketServer } = require("ws");
const { accountLevel, MAX_COORDINATE } = require("@agarddack/shared");
const packets = require("./packet");
const PlayerTracker = require("./PlayerTracker");
const { PacketHandler } = require("./PacketHandler");
const SpatialGrid = require("./SpatialGrid");
const { Cell, EjectedMass, Food, PlayerCell, Virus } = require("./entity");
const { createGameMode } = require("./gamemodes");
const BotLoader = require("./ai/BotLoader");
const { clientAddress } = require("./network");

const TICK_LENGTH = 50; // Milliseconds
const TICKS_PER_SECOND = 1000 / TICK_LENGTH;
const MAX_CATCH_UP_TICKS = 5; // Skip ticks instead of falling further and further behind
const MAX_MESSAGE_SIZE = 8 * 1024; // The largest packet is a sign-in token
const MAX_MESSAGES_PER_SECOND = 200;
const HEARTBEAT_INTERVAL = 30 * 1000;

const SNOW_SHARE = 0.35; // Part of the food that falls like snow
const VIRUS_EXP = 70;
const FOOD_EXP = 20;
const KILL_EXP_SHARE = 0.55; // Part of the experience of the victim that the killer gets
const BOT_KILL_EXP_SHARE = 0.2;

/** Only killing somebody who has played for this long counts for a killing streak. */
const STREAK_MIN_PLAYED_TIME = 3 * 60 * 1000;
const STREAK_MESSAGES = [
    "학살 중입니다!",
    "미쳐 날뛰고 있습니다!",
    "도저히 막을 수 없습니다!",
    "전장의 지배자!",
    "전장의 화신!",
    "전설의 출현!",
];

const PLAYER_COLORS = [
    { r: 235, g: 75, b: 0 }, // Orange
    { r: 255, g: 51, b: 153 }, // Pink
    { r: 255, g: 0, b: 0 }, // Red
    { r: 255, g: 255, b: 51 }, // Yellow
    { r: 255, g: 255, b: 0 }, // Bright yellow
    { r: 150, g: 18, b: 255 }, // Purple
    { r: 80, g: 245, b: 0 }, // Green
    { r: 80, g: 170, b: 240 }, // Pale blue
    { r: 55, g: 92, b: 255 }, // Blue
    { r: 0, g: 255, b: 255 }, // Sky blue
];

const SNOW_COLORS = [
    { r: 192, g: 192, b: 192 },
    { r: 224, g: 224, b: 224 },
    { r: 255, g: 255, b: 255 },
];

/** Defaults of the gameserver<id>.ini files. */
const DEFAULT_CONFIG = Object.freeze({
    serverMaxConnections: 64, // Maximum number of players, not counting bots
    serverGamemode: 0, // 0 = FFA, 1 = Teams, 2 = Experimental, 10 = Tournament, ... (see README)
    serverBots: 0, // Bots that join when the server starts
    serverViewBase: 1024, // Base view distance. High values cost bandwidth
    borderLeft: 0, // Borders of the map. Coordinates have to stay between -32767 and 32767
    borderRight: 25000,
    borderTop: 0,
    borderBottom: 25000,
    spawnInterval: 20, // Ticks between two food spawns (1 tick = 50 ms)
    foodSpawnAmount: 10, // Food per spawn
    foodStartAmount: 100,
    foodMaxAmount: 500,
    foodMass: 1,
    virusMinAmount: 10,
    virusMaxAmount: 50, // Ejected mass passes through viruses once there are this many
    virusStartMass: 100,
    virusFeedAmount: 7, // Ejected cells it takes to shoot a virus
    ejectMass: 12, // Mass of an ejected cell
    ejectMassLoss: 16, // Mass a player loses for it
    ejectSpeed: 160,
    ejectSpawnPlayer: 50, // Chance in percent that a player spawns from ejected mass
    playerStartMass: 10,
    playerMaxMass: 22500,
    playerMinMassEject: 32,
    playerMinMassSplit: 36,
    playerMaxCells: 16,
    playerRecombineTime: 30, // Seconds until the pieces of a split cell can merge
    playerMassDecayRate: 0.002, // Part of the mass that is lost per second
    playerMinMassDecay: 9, // Cells below this mass do not decay
    playerMaxNickLength: 15, // Without the skin, which is written in brackets behind the name
    playerDisconnectTime: 60, // Seconds the cells of a disconnected player stay. -1 = forever
    tourneyMaxPlayers: 12,
    tourneyPrepTime: 10, // Seconds
    tourneyEndTime: 30, // Seconds
    tourneyAutoFill: 0, // Fill up with bots after this many seconds. 0 = never
    tourneyAutoFillPlayers: 1, // Real players that are needed for tourneyAutoFill
    chatMaxMessageLength: 200,
});

/** One running game: the map, its players and the WebSocket server they connect to. */
class GameServer {
    /**
     * @param {object} options
     * @param {number} options.id        number of the server, shown in the console
     * @param {object} options.config    game rules, see DEFAULT_CONFIG
     * @param {number} options.port      port for the WebSocket server
     * @param {object} options.services  database, chatBans, verifyToken, publicId, tls, trustedProxies
     */
    constructor({ id, config, port, services }) {
        this.id = id;
        this.config = { ...DEFAULT_CONFIG, ...config };
        this.port = port;
        this.services = services;
        this.run = true; // False while the game is paused

        this.lastNodeId = 0;
        this.lastPlayerId = 0;

        this.players = new Set(); // PlayerTracker of every connection and of every bot
        this.disconnectedPlayers = new Set(); // Players that are gone, but whose cells are not
        this.bannedAddresses = new Set();

        this.nodes = []; // Every node, in no particular order
        this.grid = new SpatialGrid();
        this.nodesPlayer = new Set();
        this.nodesVirus = new Set();
        this.nodesEjected = new Set();
        this.movingNodes = new Set(); // Nodes that move without a player
        this.snow = new Set(); // Food that keeps falling
        this.currentFood = 0;

        this.leaderboard = [];
        this.tickCount = 0;
        this.tickSpawn = 0;
        this.tickTime = 0; // Moving average, in milliseconds
        this.nextTick = 0;

        for (const key of ["borderLeft", "borderRight", "borderTop", "borderBottom"]) {
            if (Math.abs(this.config[key]) > MAX_COORDINATE) {
                throw new RangeError(`${key} has to be between -${MAX_COORDINATE} and ${MAX_COORDINATE}`);
            }
        }

        this.gameMode = createGameMode(this.config.serverGamemode);
        this.bots = new BotLoader(this);
    }

    getName() {
        return `[Game:${this.id}]`;
    }

    // Lifecycle

    /** Prepares the map. Separate from `start` so that games can be simulated without a network. */
    init() {
        this.gameMode.onServerInit(this);
        for (let i = 0; i < this.config.foodStartAmount; i++) this.spawnFood();
        for (let i = 0; i < this.config.serverBots; i++) this.bots.addBot();
    }

    async start() {
        this.init();

        const { tls } = this.services;
        this.httpServer = tls ? https.createServer(tls) : http.createServer();
        this.httpServer.on("request", (_request, response) => response.writeHead(426).end());
        this.socketServer = new WebSocketServer({
            server: this.httpServer,
            perMessageDeflate: false,
            maxPayload: MAX_MESSAGE_SIZE,
        });
        this.socketServer.on("connection", (socket, request) => this.onConnection(socket, request));

        await new Promise((resolve, reject) => {
            this.socketServer.once("error", reject);
            this.httpServer.listen(this.port, resolve);
        });
        this.port = this.httpServer.address().port;

        this.nextTick = performance.now() + TICK_LENGTH;
        this.scheduleTick();
        this.heartbeat = setInterval(() => this.checkConnections(), HEARTBEAT_INTERVAL);
        console.log(`${this.getName()} ${this.gameMode.name} server listening on port ${this.port}`);
    }

    async stop() {
        clearTimeout(this.tickTimer);
        clearInterval(this.heartbeat);
        for (const socket of this.socketServer.clients) socket.terminate();
        await new Promise((resolve) => this.httpServer.close(resolve));
    }

    changeGameMode(id) {
        const gameMode = createGameMode(id);
        this.gameMode.onChange(this);
        this.gameMode = gameMode;
        gameMode.onServerInit(this);
    }

    // Main loop

    /** Runs the ticks that are due. Timers are never exact, so the schedule is kept separately. */
    scheduleTick() {
        this.tickTimer = setTimeout(
            () => {
                for (let i = 0; i < MAX_CATCH_UP_TICKS && performance.now() >= this.nextTick; i++) {
                    this.safeTick();
                    this.nextTick += TICK_LENGTH;
                }
                this.nextTick = Math.max(this.nextTick, performance.now());
                this.scheduleTick();
            },
            Math.max(0, this.nextTick - performance.now())
        );
    }

    /** An error in one tick should not take down the game for everybody. */
    safeTick() {
        const start = performance.now();
        try {
            this.tick();
        } catch (error) {
            console.error(`${this.getName()} Error in the main loop:`, error);
        }
        this.tickTime += (performance.now() - start - this.tickTime) * 0.05;
    }

    tick() {
        this.tickCount++;
        if (this.run) {
            this.movePlayerCells();
            this.moveOtherNodes();
            this.spawnTick();
            this.gameMode.onTick(this);
        }
        if (this.tickCount % TICKS_PER_SECOND === 0) {
            this.removeDisconnectedPlayers();
            if (this.run) this.updateCells();
            this.updateLeaderboard();
        }
        for (const player of this.players) player.update();
    }

    movePlayerCells() {
        for (const cell of this.nodesPlayer) {
            if (cell.ignoreCollision) continue;
            const { owner } = cell;
            if (!owner.disconnected) cell.moveTo(owner.mouse.x, owner.mouse.y, this);
            if (cell.removed) continue;
            for (const prey of this.getEdibleNodes(cell)) {
                // Eating a virus or a player can change what is left of the others
                if (!prey.removed && !cell.removed) this.eat(cell, prey);
            }
        }
    }

    eat(cell, prey) {
        prey.killedBy = cell;
        prey.onConsume(cell, this);
        this.removeNode(prey);
        if (!prey.owner && prey.cellType !== Cell.TYPE.EJECTED) {
            cell.owner.addExp(prey.cellType === Cell.TYPE.VIRUS ? VIRUS_EXP : FOOD_EXP);
        }
    }

    /** Moves viruses, ejected mass and split cells that are still flying, and the snow. */
    moveOtherNodes() {
        for (const node of this.movingNodes) {
            if (node.moveEngineTicks > 0) {
                if (!node.onAutoMove(this)) node.calcMovePhys(this);
            } else {
                this.movingNodes.delete(node);
                node.onMoveDone(this);
            }
        }
        for (const flake of this.snow) flake.fall(this);
    }

    spawnTick() {
        if (++this.tickSpawn < this.config.spawnInterval) return;
        this.tickSpawn = 0;
        const amount = Math.min(this.config.foodSpawnAmount, this.config.foodMaxAmount - this.currentFood);
        for (let i = 0; i < amount; i++) this.spawnFood();
        if (this.nodesVirus.size < this.config.virusMinAmount) this.spawnVirus();
    }

    /** Once per second: mass decay and the timers of split cells. */
    updateCells() {
        const decay = 1 - this.config.playerMassDecayRate * this.gameMode.decayMod;
        for (const cell of this.nodesPlayer) {
            if (cell.recombineTicks > 0) cell.recombineTicks--;
            if (cell.mass >= this.config.playerMinMassDecay) cell.mass *= decay;
        }
    }

    removeDisconnectedPlayers() {
        for (const player of this.disconnectedPlayers) {
            const expired = player.disconnectTimer >= 0 && player.disconnectTimer-- === 0;
            if (expired) this.removeCells(player);
            if (player.cells.length === 0) this.disconnectedPlayers.delete(player);
        }
    }

    updateLeaderboard() {
        this.leaderboard = this.gameMode.getLeaderboard(this);
        this.broadcast(packets.updateLeaderboard(this.leaderboard, this.gameMode.packetLB));
    }

    // Nodes

    getNextNodeId() {
        this.lastNodeId = (this.lastNodeId % 0x7fffffff) + 1; // 0 means "no node" in the protocol
        return this.lastNodeId;
    }

    getNewPlayerID() {
        return ++this.lastPlayerId;
    }

    addNode(node) {
        node.nodeIndex = this.nodes.length;
        this.nodes.push(node);
        this.grid.insert(node);

        const { owner } = node;
        if (owner) {
            node.setColor(owner.color);
            owner.cells.push(node);
            owner.send(packets.addNode(node));
        }
        node.onAdd(this);
        for (const player of this.players) player.onNodeAdded(node);
    }

    removeNode(node) {
        if (node.removed) return;
        node.removed = true;

        const last = this.nodes.pop();
        if (last !== node) {
            this.nodes[node.nodeIndex] = last;
            last.nodeIndex = node.nodeIndex;
        }
        this.grid.remove(node);
        this.movingNodes.delete(node);
        node.onRemove(this);
        for (const player of this.players) player.onNodeRemoved(node);

        if (node.owner && node.owner.cells.length === 0) this.onPlayerDied(node.owner, node.killedBy);
    }

    removeCells(player) {
        for (const cell of [...player.cells]) this.removeNode(cell);
    }

    removeAllNodes() {
        for (const node of [...this.nodes]) this.removeNode(node);
    }

    /** Every change of a position has to go through this method to keep the grid up to date. */
    moveNode(node, x, y) {
        const { borderLeft, borderRight, borderTop, borderBottom } = this.config;
        node.position.x = Math.min(Math.max(x, borderLeft), borderRight);
        node.position.y = Math.min(Math.max(y, borderTop), borderBottom);
        node.changedAt = this.tickCount;
        this.grid.update(node);
    }

    setAsMovingNode(node) {
        this.movingNodes.add(node);
    }

    /** Nodes that are visible in the box. */
    getNodesIn(box) {
        const found = new Set();
        this.grid.forEachIn(box, (node) => {
            if (node.cellType !== Cell.TYPE.PLAYER) found.add(node);
        });
        // Player cells can be visible although their centre is not
        for (const cell of this.nodesPlayer) {
            if (cell.isVisibleIn(box)) found.add(cell);
        }
        return found;
    }

    /** Everything that `cell` can eat at its current position. */
    getEdibleNodes(cell) {
        const { x, y } = cell.position;
        const size = cell.getSize();
        const edible = [];
        this.grid.forEachIn(
            { leftX: x - size, rightX: x + size, topY: y - size, bottomY: y + size },
            (node) => {
                if (node !== cell && this.canEat(cell, node, size)) edible.push(node);
            }
        );
        return edible;
    }

    canEat(cell, node, size) {
        if (!this.gameMode.canEat(cell, node)) return false;

        let neededMass = 1.25; // How many times heavier the eater has to be
        switch (node.cellType) {
            case Cell.TYPE.FOOD:
                return true;
            case Cell.TYPE.VIRUS:
                neededMass = 1.33;
                break;
            case Cell.TYPE.PLAYER:
                if (node.owner === cell.owner) {
                    if (cell.recombineTicks > 0 || node.recombineTicks > 0 || node.ignoreCollision)
                        return false;
                    neededMass = 1;
                } else if (this.gameMode.haveTeams && node.owner.getTeam() === cell.owner.getTeam()) {
                    return false;
                }
        }
        if (node.mass * neededMass > cell.mass) return false;

        const range = size - node.getEatingRange();
        const deltaX = node.position.x - cell.position.x;
        const deltaY = node.position.y - cell.position.y;
        return range >= 0 && deltaX * deltaX + deltaY * deltaY <= range * range;
    }

    getNearestVirus(cell, radius = 100) {
        const { x, y } = cell.position;
        let nearest = null;
        let shortest = Infinity;
        const box = { leftX: x - radius, rightX: x + radius, topY: y - radius, bottomY: y + radius };
        this.grid.forEachIn(box, (node) => {
            if (!this.nodesVirus.has(node)) return;
            const distance = Math.hypot(node.position.x - x, node.position.y - y);
            if (distance < shortest) {
                nearest = node;
                shortest = distance;
            }
        });
        return nearest;
    }

    /** True if the position is covered by a player cell of at least `minMass`. */
    isCovered({ x, y }, minMass = 0) {
        for (const cell of this.nodesPlayer) {
            if (cell.mass < minMass) continue;
            const size = cell.getSize();
            if (Math.abs(cell.position.x - x) <= size && Math.abs(cell.position.y - y) <= size) return true;
        }
        return false;
    }

    getRandomPosition() {
        const { borderLeft, borderRight, borderTop, borderBottom } = this.config;
        return {
            x: Math.floor(Math.random() * (borderRight - borderLeft)) + borderLeft,
            y: Math.floor(Math.random() * (borderBottom - borderTop)) + borderTop,
        };
    }

    getRandomColor() {
        return (
            this.gameMode.getRandomColor() || PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]
        );
    }

    // Spawning

    spawnFood() {
        const food = new Food(this.getNextNodeId(), null, this.getRandomPosition(), this.config.foodMass);
        food.isSnow = Math.random() < SNOW_SHARE;
        food.setColor(
            food.isSnow ? SNOW_COLORS[Math.floor(Math.random() * SNOW_COLORS.length)] : this.getRandomColor()
        );
        this.addNode(food);
    }

    spawnVirus() {
        const position = this.getRandomPosition();
        if (this.isCovered(position, this.config.virusStartMass)) return;
        this.addNode(new Virus(this.getNextNodeId(), null, position, this.config.virusStartMass));
    }

    spawnPlayer(player, position = this.getRandomPosition(), mass = this.config.playerStartMass) {
        player.mouse = { ...position };
        this.addNode(new PlayerCell(this.getNextNodeId(), player, { ...position }, mass));
    }

    // Actions of the players

    splitCells(player) {
        for (const cell of [...player.cells]) {
            if (player.cells.length >= this.config.playerMaxCells) return;
            if (cell.mass < this.config.playerMinMassSplit) continue;

            const angle = Math.atan2(player.mouse.x - cell.position.x, player.mouse.y - cell.position.y);
            const distance = cell.getSize() / 2;
            const speed = cell.getSpeed() * 4;
            cell.mass /= 2;

            const position = {
                x: cell.position.x + distance * Math.sin(angle),
                y: cell.position.y + distance * Math.cos(angle),
            };
            const split = new PlayerCell(this.getNextNodeId(), player, position, cell.mass);
            split.angle = angle;
            split.setMoveEngineData(speed, 32, 0.85);
            split.startRecombineTimer(this.config.playerRecombineTime);
            this.gameMode.onCellSplit(split);
            this.addNode(split);
            this.moveNode(split, position.x, position.y); // Keep it inside of the borders
            this.setAsMovingNode(split);
        }
    }

    ejectMass(player) {
        const { playerMinMassEject, ejectMass, ejectMassLoss, ejectSpeed } = this.config;
        for (const cell of player.cells) {
            if (cell.mass < playerMinMassEject) continue;

            const angle = Math.atan2(player.mouse.x - cell.position.x, player.mouse.y - cell.position.y);
            const distance = cell.getSize() + 5 + ejectMass;
            cell.mass -= ejectMassLoss;

            const position = {
                x: cell.position.x + distance * Math.sin(angle),
                y: cell.position.y + distance * Math.cos(angle),
            };
            const ejected = new EjectedMass(this.getNextNodeId(), null, position, ejectMass);
            ejected.angle = angle + Math.random() * 0.4 - 0.2;
            ejected.setMoveEngineData(ejectSpeed, 20);
            ejected.setColor(cell.color);
            this.addNode(ejected);
            this.moveNode(ejected, position.x, position.y);
            this.setAsMovingNode(ejected);
        }
    }

    /** Cuts a piece off a cell that has eaten a virus. */
    burstCell(cell, angle, mass, speed) {
        cell.mass -= mass;
        const piece = new PlayerCell(this.getNextNodeId(), cell.owner, { ...cell.position }, mass);
        piece.angle = angle;
        piece.setMoveEngineData(speed, 10);
        piece.startRecombineTimer(this.config.playerRecombineTime);
        piece.ignoreCollision = true;
        this.gameMode.onCellSplit(piece);
        this.addNode(piece);
        this.setAsMovingNode(piece);
    }

    shootVirus(parent) {
        const virus = new Virus(
            this.getNextNodeId(),
            null,
            { ...parent.position },
            this.config.virusStartMass
        );
        virus.angle = parent.angle;
        virus.setMoveEngineData(200, 20);
        this.addNode(virus);
        this.setAsMovingNode(virus);
    }

    // Players

    spawn(player, name) {
        player.startLife(name);
        player.spectate = false;
        player.freeRoam = false;
        this.gameMode.onPlayerSpawn(this, player);
    }

    onPlayerDied(victim, killerCell) {
        const killer = killerCell ? killerCell.owner : null;
        const game = victim.endLife();

        if (killer && killer !== victim) {
            killer.addExp(game.exp * (victim.isBot ? BOT_KILL_EXP_SHARE : KILL_EXP_SHARE));
            if (!victim.isBot) {
                killer.kills++;
                if (game.playedTime >= STREAK_MIN_PLAYED_TIME) this.announceStreak(killer);
            }
        }
        if (!victim.isBot && game.exp > 0) this.saveGame(victim, game);
    }

    announceStreak(killer) {
        const streak = ++killer.killStreak;
        const last = STREAK_MESSAGES.length;
        const message =
            streak > last ? `${STREAK_MESSAGES[last - 1]}(${streak}킬)` : STREAK_MESSAGES[streak - 1];
        this.broadcast(packets.chat(killer.getSender(), message));
    }

    async saveGame(player, game) {
        player.totalExp += game.exp;
        player.accountLevel = player.uid ? accountLevel(player.totalExp) : 0;
        try {
            await this.services.database.saveGame({ ...game, gamemode: this.gameMode.ID });
        } catch (error) {
            console.error(`${this.getName()} Could not save a game: ${error.message}`);
        }
    }

    toggleSpectate(player) {
        player.freeRoam = !player.freeRoam;
        player.spectateTarget = null;
        player.spectate = true;
        player.viewTimer = 0;
    }

    /** Players that can be watched, best ones first if the game mode has a ranking. */
    getSpectateCandidates() {
        const candidates = this.gameMode.specByLeaderboard ? this.leaderboard : [...this.players];
        return candidates.filter((player) => player.cells.length > 0);
    }

    getSpectateTarget(player) {
        const target = player.spectateTarget;
        const canStay = target !== null && this.players.has(target) && target.cells.length > 0;
        if (!canStay) player.spectateTarget = this.getSpectateCandidates()[0] || null;
        return player.spectateTarget;
    }

    switchSpectator(player) {
        const candidates = this.getSpectateCandidates();
        const next = candidates.indexOf(player.spectateTarget) + 1;
        player.spectateTarget = candidates[next % candidates.length] || null;
        player.viewTimer = 0;
    }

    /** Links a connection to a Firebase account. `data` comes straight from the client. */
    async authenticate(player, { token, visitorId }) {
        if (typeof visitorId === "string" && /^[\w-]{1,64}$/.test(visitorId)) player.visitorId = visitorId;

        const uid = await this.services.verifyToken(token);
        if (uid === player.uid) return;
        player.uid = uid;
        player.totalExp = 0;
        player.accountLevel = 0;
        player.publicId = this.services.publicId(player);
        player.send(packets.identity(player.publicId));
        if (!uid) return;

        try {
            const account = await this.services.database.getAccount(uid);
            if (player.uid !== uid) return; // Signed out in the meantime
            player.totalExp += account.totalExp;
            player.accountLevel = accountLevel(player.totalExp);
        } catch (error) {
            console.error(`${this.getName()} Could not load an account: ${error.message}`);
        }
    }

    // Chat

    /** @param target public id of the recipient of a direct message, or null for everybody */
    chat(player, message, target) {
        const sender = player.getSender();
        if (this.services.chatBans.isBanned(player)) {
            player.send(packets.chat(sender, "채팅이 제한된 상태입니다.", { direct: true }));
            return;
        }

        const buffer = packets.chat(sender, message, { direct: target !== null });
        for (const other of this.players) {
            if (target === null || other === player || other.publicId === target) other.send(buffer);
        }
        this.services.database
            .saveChat({
                address: player.address,
                name: sender.name,
                message,
                uid: player.uid,
                visitorId: player.visitorId,
                publicId: player.publicId,
            })
            .catch((error) => console.error(`${this.getName()} Could not save a message: ${error.message}`));
    }

    ping(player, type, x, y) {
        if (player.cells.length === 0 || this.services.chatBans.isBanned(player)) return;
        this.broadcast(packets.ping(player.getSender(), type, x, y));
    }

    broadcast(buffer) {
        for (const player of this.players) player.send(buffer);
    }

    // Connections

    get humanCount() {
        let count = 0;
        for (const player of this.players) if (!player.isBot) count++;
        return count;
    }

    onConnection(socket, request) {
        const address = clientAddress(request, this.services.trustedProxies);
        if (this.bannedAddresses.has(address)) {
            socket.close(1008, "Banned");
            return;
        }
        if (this.humanCount >= this.config.serverMaxConnections) {
            socket.close(1013, "Server is full");
            return;
        }

        const player = new PlayerTracker(this, socket, address);
        player.publicId = this.services.publicId(player);
        this.players.add(player);

        const handler = new PacketHandler(this, player);
        socket.isAlive = true;
        let messages = 0;
        let second = 0;
        socket.on("message", (message) => {
            const now = Math.floor(performance.now() / 1000);
            if (now !== second) {
                second = now;
                messages = 0;
            }
            if (++messages > MAX_MESSAGES_PER_SECOND) socket.terminate();
            else handler.handleMessage(message);
        });
        socket.on("pong", () => (socket.isAlive = true));
        socket.on("error", () => {}); // "close" follows
        socket.on("close", () => this.onDisconnect(player));
    }

    onDisconnect(player) {
        this.players.delete(player);
        player.disconnected = true;
        player.disconnectTimer = this.config.playerDisconnectTime;
        if (player.cells.length > 0) this.disconnectedPlayers.add(player);
    }

    /** Detects connections that disappeared without a goodbye. */
    checkConnections() {
        for (const socket of this.socketServer.clients) {
            if (!socket.isAlive) {
                socket.terminate();
                continue;
            }
            socket.isAlive = false;
            socket.ping();
        }
    }
}

module.exports = { GameServer, DEFAULT_CONFIG, TICK_LENGTH, STREAK_MIN_PLAYED_TIME };
