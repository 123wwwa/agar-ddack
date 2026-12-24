"use strict";

const { levelFromExp } = require("@agarddack/shared");
const packets = require("./packet");

const VIEW_INTERVAL = 10; // Ticks between two calculations of what a player can see
const SPECTATOR_VIEW_INTERVAL = 4;

const FREE_ROAM_SIGHT = 3200;
const FREE_ROAM_ZOOM = 0.3;
const FREE_ROAM_SPEED = 35; // Units per tick

/** Clients that are this many bytes behind are disconnected. */
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;

/** Everything the server knows about one player: the cells, the view and the progress. */
class PlayerTracker {
    constructor(gameServer, socket = null, address = "") {
        this.gameServer = gameServer;
        this.socket = socket; // WebSocket, or null for bots
        this.pID = gameServer.getNewPlayerID();
        this.isBot = false;

        // Identity
        this.address = address;
        this.uid = ""; // Firebase uid once the player has proven it, "" for guests
        this.visitorId = "";
        this.publicId = 0;
        this.totalExp = 0;
        this.accountLevel = 0;

        // Current life
        this.name = "";
        this.color = { r: 153, g: 153, b: 153 };
        this.team = 0;
        this.cells = [];
        this.score = 0;
        this.exp = 0;
        this.level = 0;
        this.kills = 0;
        this.killStreak = 0;
        this.startTime = 0;
        this.disconnected = false;
        this.disconnectTimer = 0; // Seconds until the cells of a disconnected player are removed

        // Input. The actions are carried out by the next tick, so spamming packets has no effect.
        this.mouse = { x: 0, y: 0 };
        this.pressSplit = false;
        this.pressEject = false;
        this.pressAction = false;

        // View
        const { borderLeft, borderRight, borderTop, borderBottom } = gameServer.config;
        this.centerPos = { x: (borderLeft + borderRight) / 2, y: (borderTop + borderBottom) / 2 };
        this.viewBox = { leftX: 0, rightX: 0, topY: 0, bottomY: 0 };
        this.viewTimer = 0;
        this.visibleNodes = new Set();
        this.addedNodes = [];
        this.destroyedNodes = [];
        this.sentExp = 0;
        this.sentKills = 0;

        // Spectating
        this.spectate = false;
        this.freeRoam = false;
        this.spectateTarget = null; // The player that this one watches

        gameServer.gameMode.onPlayerInit(this);
    }

    getName() {
        return this.name;
    }

    getTeam() {
        return this.team;
    }

    setColor(color) {
        this.color = { r: color.r, g: color.g, b: color.b };
        for (const cell of this.cells) cell.setColor(color);
    }

    updateScore() {
        this.score = Math.floor(this.cells.reduce((sum, cell) => sum + cell.mass, 0));
        return this.score;
    }

    // Progress

    addExp(exp) {
        this.exp += Math.floor(exp);
        this.level = levelFromExp(this.exp);
    }

    startLife(name) {
        this.name = name;
        this.startTime = Date.now();
        this.exp = 0;
        this.level = 0;
        this.kills = 0;
        this.killStreak = 0;
        this.viewTimer = 0;
    }

    /** The result of the current life, which ends now. */
    endLife() {
        const result = {
            uid: this.uid,
            name: this.name,
            color: this.color,
            exp: this.exp,
            kills: this.kills,
            playedTime: Date.now() - this.startTime,
        };
        this.exp = 0;
        this.level = 0;
        this.kills = 0;
        this.killStreak = 0;
        return result;
    }

    // Network

    send(buffer) {
        const { socket } = this;
        if (!socket || socket.readyState !== socket.OPEN) return;
        if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
            socket.terminate();
            return;
        }
        socket.send(buffer);
    }

    /** What other players get to know about the author of a message. */
    getSender() {
        const alive = this.cells.length > 0;
        return {
            name: this.name || (alive ? `Agar DDack(${this.pID % 1000})` : "관전자"),
            color: alive ? this.cells[0].color : { r: 153, g: 153, b: 153 },
            publicId: this.publicId,
            uid: this.uid,
            accountLevel: this.accountLevel,
        };
    }

    // Called by the game server

    onNodeAdded(node) {
        const visible = node.owner === this || (!this.isFollowing() && node.isVisibleIn(this.viewBox));
        if (!visible) return;
        this.visibleNodes.add(node);
        this.addedNodes.push(node);
    }

    onNodeRemoved(node) {
        if (this.visibleNodes.delete(node)) this.destroyedNodes.push(node);
    }

    update() {
        this.runActions();

        const hidden = [];
        if (this.spectate) this.updateCamera();
        if (--this.viewTimer <= 0) {
            this.viewTimer = this.spectate ? SPECTATOR_VIEW_INTERVAL : VIEW_INTERVAL;
            this.refreshView(hidden);
        }

        const added = this.addedNodes.filter((node) => !node.removed);
        const isNew = new Set(added);
        const updated = [];
        const tick = this.gameServer.tickCount;
        const updateAll = this.gameServer.gameMode.updatesAllNodes;
        for (const node of this.visibleNodes) {
            if ((updateAll || node.needsUpdate(tick)) && !isNew.has(node)) updated.push(node);
        }

        if (added.length || updated.length || hidden.length || this.destroyedNodes.length) {
            this.send(packets.updateNodes(this.destroyedNodes, added, updated, hidden));
        }
        this.addedNodes = [];
        this.destroyedNodes = [];

        if (this.exp !== this.sentExp || this.kills !== this.sentKills) {
            this.sentExp = this.exp;
            this.sentKills = this.kills;
            this.send(packets.playerStats(this.exp, this.kills));
        }
    }

    runActions() {
        const { gameServer } = this;
        if (!gameServer.run) this.pressSplit = this.pressEject = false;
        if (this.pressSplit) gameServer.gameMode.pressSpace(gameServer, this);
        if (this.pressEject) gameServer.gameMode.pressW(gameServer, this);
        if (this.pressAction) gameServer.gameMode.pressQ(gameServer, this);
        this.pressSplit = this.pressEject = this.pressAction = false;
    }

    // View

    /** True while the player watches somebody else. */
    isFollowing() {
        return this.spectate && !this.freeRoam;
    }

    refreshView(hidden) {
        const visible = this.calcVisibleNodes();
        for (const node of this.visibleNodes) {
            if (!visible.has(node)) hidden.push(node);
        }
        for (const node of visible) {
            if (!this.visibleNodes.has(node)) this.addedNodes.push(node);
        }
        this.visibleNodes = visible;
    }

    calcVisibleNodes() {
        if (this.isFollowing()) {
            const target = this.gameServer.getSpectateTarget(this);
            return new Set(target ? target.visibleNodes : []);
        }

        this.updateCenter();
        const sight = this.getSightRange();
        this.viewBox = {
            leftX: this.centerPos.x - sight,
            rightX: this.centerPos.x + sight,
            topY: this.centerPos.y - sight,
            bottomY: this.centerPos.y + sight,
        };
        const visible = this.gameServer.getNodesIn(this.viewBox);
        for (const cell of this.cells) visible.add(cell);
        return visible;
    }

    getSightRange() {
        if (this.spectate) return FREE_ROAM_SIGHT;
        const totalSize = this.cells.reduce((sum, cell) => sum + cell.getSize(), 1);
        return this.gameServer.config.serverViewBase / Math.pow(Math.min(64 / totalSize, 1), 0.4);
    }

    updateCenter() {
        if (this.cells.length === 0) return;
        let x = 0;
        let y = 0;
        for (const cell of this.cells) {
            x += cell.position.x;
            y += cell.position.y;
        }
        this.centerPos = { x: x / this.cells.length, y: y / this.cells.length };
    }

    /** Moves the camera of a spectator: towards the mouse, or along with the watched player. */
    updateCamera() {
        if (this.freeRoam) {
            const { borderLeft, borderRight, borderTop, borderBottom } = this.gameServer.config;
            const deltaX = this.mouse.x - this.centerPos.x;
            const deltaY = this.mouse.y - this.centerPos.y;
            const distance = Math.hypot(deltaX, deltaY);
            if (distance > FREE_ROAM_SPEED) {
                const x = this.centerPos.x + (deltaX / distance) * FREE_ROAM_SPEED;
                const y = this.centerPos.y + (deltaY / distance) * FREE_ROAM_SPEED;
                this.centerPos = {
                    x: Math.min(Math.max(x, borderLeft), borderRight),
                    y: Math.min(Math.max(y, borderTop), borderBottom),
                };
            }
            this.send(packets.updatePosition(this.centerPos.x, this.centerPos.y, FREE_ROAM_ZOOM));
            return;
        }

        const target = this.gameServer.getSpectateTarget(this);
        if (!target) return;
        target.updateCenter();
        this.centerPos = { ...target.centerPos };
        const zoom = Math.pow(Math.min(40.5 / Math.sqrt(100 * target.updateScore()), 1), 0.4) * 0.75;
        this.send(packets.updatePosition(this.centerPos.x, this.centerPos.y, zoom));
    }
}

module.exports = PlayerTracker;
