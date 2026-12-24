import { ClientPacket, PING_TYPES, ServerPacket } from "@agarddack/shared";
import { Camera } from "./Camera.js";
import { Connection } from "./Connection.js";
import { Input } from "./Input.js";
import { Renderer } from "./Renderer.js";
import { World } from "./World.js";
import { encodeAuth, encodeChat, encodeMouse, encodePing, encodeSignal, encodeSpawn } from "./protocol.js";

const INPUT_INTERVAL = 40;
const SPLIT_INTERVAL = 50;

const PING_SOUNDS = PING_TYPES.map(({ id }) => `/audio/${id}.wav`);

/**
 * The game without its user interface. It draws on `canvas` and reports everything else through
 * `events`: onStatus(status), onSpawn(), onDeath(), onStats({ exp, kills }), onChat(message),
 * onPing(ping) (return false to hide it), onOwnId(publicId), onPingMenu(point), onMenu(),
 * onChatOpen()
 *
 * @param findServer     async, returns the URL of a game server
 * @param getPreferences returns { settings, shortcuts }
 * @param getAuth        async, returns { token, visitorId }. The token is empty for guests
 */
export class GameClient {
    constructor({ canvas, skinUrl, findServer, getPreferences, getAuth, events }) {
        this.events = events;
        this.getPreferences = getPreferences;
        this.getAuth = getAuth;
        this.world = new World();
        this.camera = new Camera();
        this.isAlive = false;
        this.isSpectating = false;
        this.isFrozen = false;
        this.score = 0;
        this.autofeedTimer = null;
        this.splitTimers = new Set();
        this.sounds = [];
        this.pingTarget = null;

        const getSettings = () => getPreferences().settings;
        this.renderer = new Renderer({
            canvas,
            skinUrl,
            getSettings,
            world: this.world,
            camera: this.camera,
        });
        this.input = new Input({
            canvas,
            getSettings,
            getShortcuts: () => getPreferences().shortcuts,
            actions: {
                split: (times) => this.split(times),
                feed: () => this.signal(ClientPacket.EJECT),
                setAutofeed: (isOn) => this.setAutofeed(isOn),
                freeze: () => (this.isFrozen = !this.isFrozen),
                spectate: () => this.spectate(),
                openMenu: () => events.onMenu(),
                openChat: () => events.onChatOpen(),
                openPing: (point) => this.openPing(point),
                ping: (type) => this.sendPing(type),
                zoom: (factor) => this.camera.changeZoom(factor),
            },
        });
        this.connection = new Connection({
            findServer,
            onStatus: (status) => this.onStatus(status),
            onPacket: (packet) => this.handlers[packet.type]?.(packet),
        });

        this.handlers = {
            [ServerPacket.UPDATE_NODES]: (packet) => this.updateNodes(packet),
            [ServerPacket.UPDATE_POSITION]: ({ x, y, zoom }) => (this.camera.target = { x, y, zoom }),
            [ServerPacket.DRAW_LINE]: (point) => (this.renderer.line = point),
            [ServerPacket.ADD_NODE]: ({ id }) => this.world.ownIds.add(id),
            [ServerPacket.LEADERBOARD_TEXT]: (packet) => this.renderer.setLeaderboard(packet),
            [ServerPacket.LEADERBOARD_FFA]: (packet) => this.renderer.setLeaderboard(packet),
            [ServerPacket.LEADERBOARD_TEAMS]: (packet) => this.renderer.setLeaderboard(packet),
            [ServerPacket.BORDER]: (packet) => this.setBorder(packet),
            [ServerPacket.IDENTITY]: ({ publicId }) => events.onOwnId(publicId),
            [ServerPacket.PLAYER_STATS]: (packet) => this.isAlive && events.onStats(packet),
            [ServerPacket.CHAT]: (packet) => events.onChat(packet),
            [ServerPacket.PING]: (packet) => this.showPing(packet),
        };
    }

    start() {
        this.listeners = new AbortController();
        const { signal } = this.listeners;
        window.addEventListener("resize", () => this.resize(), { signal });
        document.fonts?.addEventListener("loadingdone", () => this.renderer.clearTexts(), { signal });
        this.resize();
        this.inputTimer = setInterval(() => this.sendMouse(), INPUT_INTERVAL);
        this.frame = requestAnimationFrame(() => this.draw());
        this.connection.connect();
    }

    destroy() {
        this.connection.close();
        this.input.destroy();
        this.listeners?.abort();
        clearInterval(this.inputTimer);
        cancelAnimationFrame(this.frame);
        for (const timer of this.splitTimers) clearTimeout(timer);
    }

    resize() {
        this.renderer.resize(window.innerWidth, window.innerHeight);
    }

    draw() {
        this.frame = requestAnimationFrame(() => this.draw());
        const now = performance.now();
        this.world.animate(now, this.animationDuration);
        this.camera.follow(this.world.ownCells, now);
        this.renderer.draw(now, { score: this.score, touch: this.input.joystick, mouse: this.getMouse() });
    }

    get animationDuration() {
        return this.getPreferences().settings.animationDuration;
    }

    /* ---------- Messages of the server ---------- */

    onStatus(status) {
        if (status === "open") {
            this.authenticate();
        } else {
            this.world.clear();
            this.renderer.setLeaderboard(null);
            this.isSpectating = false;
            this.die();
        }
        this.events.onStatus(status);
    }

    setBorder({ left, top, right, bottom }) {
        this.world.border = { left, top, right, bottom };
        if (!this.isAlive) this.camera.jumpTo((left + right) / 2, (top + bottom) / 2);
    }

    updateNodes(packet) {
        this.world.update(packet, performance.now(), this.animationDuration);
        const { ownCells } = this.world;
        if (ownCells.length > 0) {
            if (!this.isAlive) this.live(ownCells[0]);
            const mass = ownCells.reduce((sum, cell) => sum + cell.toSize * cell.toSize, 0) / 100;
            this.score = Math.max(this.score, mass);
        } else if (this.world.ownIds.size === 0) {
            this.die();
        }
    }

    live(cell) {
        this.isAlive = true;
        this.isSpectating = false;
        this.isFrozen = false;
        this.score = 0;
        this.camera.jumpTo(cell.x, cell.y);
        this.events.onSpawn();
    }

    die() {
        if (!this.isAlive) return;
        this.isAlive = false;
        this.isFrozen = false;
        this.renderer.line = null;
        this.setAutofeed(false);
        this.events.onDeath();
    }

    showPing(packet) {
        if (this.events.onPing(packet) === false) return;
        const { pingType, x, y } = packet;
        this.renderer.addPing(pingType, x, y, performance.now());
        if (!PING_SOUNDS[pingType]) return;
        const sound = (this.sounds[pingType] ||= new Audio(PING_SOUNDS[pingType]));
        sound.volume = this.getPreferences().settings.volume;
        sound.currentTime = 0;
        sound.play().catch(() => {}); // Not allowed before the first click on the page
    }

    /* ---------- Messages for the server ---------- */

    signal(type) {
        this.connection.send(encodeSignal(type));
    }

    /** Tells the server who the player is. Has to be called when that changes. */
    async authenticate() {
        if (!this.connection.isOpen) return;
        try {
            this.connection.send(encodeAuth(await this.getAuth()));
        } catch (error) {
            console.warn("Could not sign in to the game server:", error);
        }
    }

    play(name) {
        this.connection.send(encodeSpawn(name));
    }

    /** The first call lets the camera follow the mouse, every other one switches to the best player or back. */
    spectate() {
        if (this.isAlive) return;
        this.isSpectating = true;
        this.isFrozen = false;
        this.signal(ClientPacket.SPECTATE);
    }

    /** Splits several times in a row. Spectators use the same key to watch the next player. */
    split(times) {
        if (this.isSpectating) return this.signal(ClientPacket.ACTION);
        this.sendMouse();
        this.signal(ClientPacket.SPLIT);
        for (let i = 1; i < times; i++) {
            const timer = setTimeout(() => {
                this.splitTimers.delete(timer);
                this.signal(ClientPacket.SPLIT);
            }, i * SPLIT_INTERVAL);
            this.splitTimers.add(timer);
        }
    }

    setAutofeed(isOn) {
        clearInterval(this.autofeedTimer);
        if (!isOn || !this.isAlive) return;
        this.signal(ClientPacket.EJECT);
        this.autofeedTimer = setInterval(() => this.signal(ClientPacket.EJECT), INPUT_INTERVAL);
    }

    getMouse() {
        if (this.isFrozen) return { x: this.camera.x, y: this.camera.y };
        return this.camera.toWorld(this.input.pointer.x, this.input.pointer.y);
    }

    sendMouse() {
        if (!this.isAlive && !this.isSpectating) return;
        const { x, y } = this.getMouse();
        this.connection.send(encodeMouse(x, y));
    }

    chat(text, recipientId) {
        this.connection.send(encodeChat(text, recipientId));
    }

    openPing(point) {
        if (point) this.pingTarget = this.camera.toWorld(point.x, point.y);
        this.events.onPingMenu(point);
    }

    sendPing(type) {
        const { x, y } = this.pingTarget;
        this.connection.send(encodePing(type, Math.round(x), Math.round(y)));
    }
}
