"use strict";

const { GameServer } = require("../src/GameServer");
const { NoDatabase } = require("../src/database");
const ChatBans = require("../src/ChatBans");
const { createPublicIds } = require("../src/identity");
const PlayerTracker = require("../src/PlayerTracker");

function createServices(overrides = {}) {
    const database = overrides.database || new NoDatabase();
    return {
        database,
        chatBans: new ChatBans(database),
        verifyToken: async (token) => (token && token.startsWith("valid-") ? token.slice(6) : ""),
        publicId: createPublicIds("test"),
        tls: null,
        trustedProxies: 0,
        ...overrides,
    };
}

/** A game without a network and without random food or viruses. */
function createGame(config = {}, services = createServices()) {
    const game = new GameServer({
        id: 1,
        port: 0,
        services,
        config: {
            borderRight: 5000,
            borderBottom: 5000,
            foodStartAmount: 0,
            foodSpawnAmount: 0,
            foodMaxAmount: 0,
            virusMinAmount: 0,
            playerStartMass: 100,
            playerMassDecayRate: 0,
            ...config,
        },
    });
    game.init();
    return game;
}

/** A socket that remembers what was sent to it. */
class FakeSocket {
    constructor() {
        this.OPEN = 1;
        this.readyState = 1;
        this.bufferedAmount = 0;
        this.sent = [];
        this.closed = false;
    }
    send(buffer) {
        this.sent.push(buffer);
    }
    close() {
        this.closed = true;
    }
    terminate() {
        this.closed = true;
    }
    ofType(id) {
        return this.sent.filter((buffer) => buffer[0] === id);
    }
}

let addresses = 0;

function connect(game, address = `10.0.0.${++addresses}`) {
    const player = new PlayerTracker(game, new FakeSocket(), address);
    player.publicId = game.services.publicId(player);
    game.players.add(player);
    return player;
}

/** Connects a player and puts it at a fixed position. */
function join(game, name, position, mass) {
    const player = connect(game);
    player.startLife(name);
    game.spawnPlayer(player, position, mass);
    return player;
}

/** The structures that describe the world have to agree with each other. */
function assertConsistent(assert, game) {
    const players = new Set([...game.players, ...game.disconnectedPlayers]);
    game.nodes.forEach((node, index) => {
        assert.equal(node.nodeIndex, index);
        assert.equal(node.removed, false);
        assert.equal(node.gridBucket[node.gridIndex], node);
        assert.equal(node.gridBucket, game.grid.bucketAt(node.position.x, node.position.y));
        assert.ok(Number.isFinite(node.position.x) && Number.isFinite(node.position.y), "position");
        assert.ok(Number.isFinite(node.mass) && node.mass > 0, `mass ${node.mass}`);
        assert.ok(node.position.x >= game.config.borderLeft && node.position.x <= game.config.borderRight);
        assert.ok(node.position.y >= game.config.borderTop && node.position.y <= game.config.borderBottom);
    });
    let inGrid = 0;
    for (const bucket of game.grid.buckets.values()) inGrid += bucket.length;
    assert.equal(inGrid, game.nodes.length);
    assert.equal(game.nodes.filter((node) => node.cellType === 1).length, game.currentFood);

    let cells = 0;
    for (const player of players) {
        cells += player.cells.length;
        for (const cell of player.cells) assert.ok(game.nodesPlayer.has(cell));
        assert.ok(player.cells.length <= game.config.playerMaxCells);
        for (const node of player.visibleNodes) assert.equal(node.removed, false);
    }
    assert.equal(cells, game.nodesPlayer.size);
}

module.exports = { createGame, createServices, connect, join, FakeSocket, assertConsistent };
