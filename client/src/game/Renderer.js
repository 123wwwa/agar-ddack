import { PING_TYPES } from "@agarddack/shared";
import { LabelCache, SkinCache, isLoaded, loadImage } from "./imageCache.js";
import { drawLeaderboard, drawMinimap } from "./hud.js";

const FONT_FAMILY = '"Pretendard Variable", Pretendard, sans-serif';
const GRID_SIZE = 50;
const MAX_PIXEL_RATIO = 2;
const HUD_MARGIN = 10;
const PING_SIZE = 300;
const PING_DURATION = 3000;

/** With the setting "ignoreSmall", players with more mass than this do not see food. */
const FOOD_MASS_LIMIT = 1000;

/** Cells need this size on the screen, in pixels, to show their name and mass. */
const MIN_LABELED_SIZE = 20;

const PING_IMAGES = {
    assemble: "assemble.png",
    help: "help.png",
    missing: "missing.png",
    danger: "warn.png",
};

const massFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** Draws the world on a canvas. */
export class Renderer {
    /**
     * @param getSettings returns the current settings of the user
     * @param skinUrl     folder that contains the skins
     */
    constructor({ canvas, world, camera, getSettings, skinUrl }) {
        this.canvas = canvas;
        this.context = canvas.getContext("2d", { alpha: false });
        this.world = world;
        this.camera = camera;
        this.getSettings = getSettings;
        this.skins = new SkinCache(skinUrl);
        this.labels = new LabelCache(FONT_FAMILY);
        this.pings = [];
        this.line = null;
        this.leaderboard = null;
        this.layers = {}; // Canvases of the parts that rarely change
        this.pixelRatio = 1;

        this.pingImages = PING_TYPES.map(({ id }) => loadImage(`/img/${PING_IMAGES[id]}`));
        this.background = null;
        this.tree = null;

        this.frames = 0;
        this.fps = 0;
        this.fpsUpdated = 0;
    }

    /** Has to be called when a font has been loaded. */
    clearTexts() {
        this.labels.clear();
        this.layers = {};
    }

    setLeaderboard(leaderboard) {
        this.leaderboard = leaderboard;
        this.layers.leaderboard = null;
    }

    addPing(type, x, y, now) {
        this.pings.push({ type, x, y, end: now + PING_DURATION });
    }

    resize(width, height) {
        const { ignoreSmall } = this.getSettings();
        // More pixels look sharper on displays with a high resolution, but need more time
        this.pixelRatio = ignoreSmall ? 1 : Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        this.canvas.width = Math.round(width * this.pixelRatio);
        this.canvas.height = Math.round(height * this.pixelRatio);
        this.camera.resize(width, height);
        this.layers = {};
    }

    draw(now, { score, touch, mouse }) {
        this.countFrame(now);
        const { context, camera, world, pixelRatio } = this;
        const settings = this.getSettings();
        const ownCells = world.ownCells;

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        this.drawBackground(settings);

        const scale = pixelRatio * camera.zoom;
        context.setTransform(
            scale,
            0,
            0,
            scale,
            (camera.width / 2) * pixelRatio - camera.x * scale,
            (camera.height / 2) * pixelRatio - camera.y * scale
        );
        const hideFood =
            settings.ignoreSmall && ownCells.reduce((mass, cell) => mass + cell.mass, 0) > FOOD_MASS_LIMIT;
        for (const cell of world.fading) this.drawCell(cell, settings, now);
        for (const cell of world.getSortedCells()) {
            if (!(hideFood && cell.isFood)) this.drawCell(cell, settings, now);
        }
        this.drawLines(ownCells, mouse, settings);
        this.drawBorder(settings);
        this.drawPings(now);

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        if (settings.showLeaderBoard) this.drawLeaderboard(settings);
        if (ownCells.length > 0) {
            this.drawMinimap(ownCells, settings);
            this.drawScore(score);
        }
        if (touch) this.drawJoystick(touch);
    }

    countFrame(now) {
        this.frames++;
        if (now - this.fpsUpdated < 1000) return;
        this.fps = Math.round((this.frames * 1000) / (now - this.fpsUpdated));
        this.fpsUpdated = now;
        this.frames = 0;
    }

    drawBackground({ showBackground, showDarkTheme }) {
        const { context, camera } = this;
        const { width, height, zoom } = camera;
        context.globalAlpha = 1;
        context.fillStyle = showDarkTheme ? "#111111" : "#F2FBFF";
        context.fillRect(0, 0, width, height);

        if (showBackground) {
            this.background ||= loadImage("/img/winter_forest.jpg");
            if (isLoaded(this.background)) context.drawImage(this.background, 0, 0, width, height);
            return;
        }

        const step = GRID_SIZE * zoom;
        // Position of the first line: how far the edge of the screen is away from the last one
        const start = (center, length) => {
            const offset = (length / 2 - center * zoom) % step;
            return offset < 0 ? offset + step : offset;
        };
        context.beginPath();
        for (let x = start(camera.x, width); x < width; x += step) {
            context.moveTo(x, 0);
            context.lineTo(x, height);
        }
        for (let y = start(camera.y, height); y < height; y += step) {
            context.moveTo(0, y);
            context.lineTo(width, y);
        }
        context.globalAlpha = 0.2;
        context.lineWidth = Math.min(1, zoom);
        context.strokeStyle = showDarkTheme ? "#AAAAAA" : "#000000";
        context.stroke();
    }

    drawCell(cell, settings, now) {
        const { context, camera } = this;
        if (!camera.isVisible(cell)) return;

        let alpha = settings.cellTrans ? 0.75 : 1;
        if (cell.isDestroyed) alpha *= Math.max(0, 1 - (now - cell.movedAt) / settings.animationDuration);
        const radius = cell.size * camera.zoom;
        const hasOutline = cell.isSpiked || (!settings.smooth && radius > 5);

        context.globalAlpha = alpha;
        context.fillStyle = settings.showColor ? cell.color : "#FFFFFF";
        context.beginPath();
        if (hasOutline) {
            cell.wobble(camera.zoom, this.world.border);
            cell.traceOutline(context);
        } else {
            context.arc(cell.x, cell.y, cell.size, 0, 2 * Math.PI);
        }
        context.fill();
        if (hasOutline) {
            context.lineWidth = 10;
            context.lineJoin = cell.isSpiked ? "miter" : "round";
            context.strokeStyle = settings.showColor ? cell.color : "#AAAAAA";
            context.stroke();
        }

        const image = this.getCellImage(cell, settings);
        if (image)
            context.drawImage(image, cell.x - cell.size, cell.y - cell.size, cell.size * 2, cell.size * 2);

        if (radius > MIN_LABELED_SIZE && !cell.isDestroyed) {
            context.globalAlpha = 1;
            this.drawLabels(cell, settings);
        }
    }

    getCellImage(cell, { showSkin, showBackground }) {
        if (cell.isSpiked && showBackground) {
            this.tree ||= loadImage("/img/christmastree.png");
            return isLoaded(this.tree) ? this.tree : null;
        }
        return showSkin && cell.skin ? this.skins.get(cell.skin) : null;
    }

    drawLabels(cell, { showName, showMass }) {
        const size = Math.max(0.3 * cell.size, 24);
        const scale = this.camera.zoom * this.pixelRatio;
        const hasName = cell.name && (showName || cell.isOwn);
        if (hasName) this.labels.draw(this.context, cell.name, cell.x, cell.y, size, scale);
        if (showMass && cell.size > 60) {
            const y = hasName ? cell.y + size * 0.9 : cell.y;
            this.labels.draw(
                this.context,
                massFormat.format(Math.floor(cell.mass)),
                cell.x,
                y,
                size / 2,
                scale
            );
        }
    }

    drawLines(ownCells, mouse, { mouseLine, showDarkTheme }) {
        const { context } = this;
        const connect = (target, color, alpha) => {
            context.globalAlpha = alpha;
            context.strokeStyle = color;
            context.lineWidth = 10;
            context.lineCap = "round";
            context.beginPath();
            for (const { x, y } of ownCells) {
                context.moveTo(x, y);
                context.lineTo(target.x, target.y);
            }
            context.stroke();
        };
        if (mouseLine) connect(mouse, showDarkTheme ? "#FFFFFF" : "#000000", 0.75);
        if (this.line) connect(this.line, "#FFAAAA", 0.5);
    }

    drawBorder({ showDarkTheme }) {
        const { left, top, right, bottom } = this.world.border;
        this.context.globalAlpha = 1;
        this.context.lineWidth = 5;
        this.context.strokeStyle = showDarkTheme ? "#FFFFFF" : "#000000";
        this.context.strokeRect(left, top, right - left, bottom - top);
    }

    drawPings(now) {
        this.pings = this.pings.filter((ping) => ping.end > now);
        this.context.globalAlpha = 0.7;
        for (const { type, x, y } of this.pings) {
            const image = this.pingImages[type];
            if (image && isLoaded(image)) {
                this.context.drawImage(image, x - PING_SIZE / 2, y - PING_SIZE / 2, PING_SIZE, PING_SIZE);
            }
        }
    }

    drawLeaderboard({ showName }) {
        if (!this.leaderboard) return;
        const { width, height } = this.camera;
        this.layers.leaderboard ||= drawLeaderboard(this.leaderboard, {
            isOwnNode: (id) => this.world.ownIds.has(id),
            showNames: showName,
            scale: (Math.min(0.22 * height, 200, 0.3 * width) / 200) * this.pixelRatio,
            fontFamily: FONT_FAMILY,
        });
        this.drawLayer(this.layers.leaderboard, (layerWidth) => [
            width - layerWidth - HUD_MARGIN,
            HUD_MARGIN,
        ]);
    }

    drawMinimap(ownCells, { showDarkTheme }) {
        const { context, camera } = this;
        const { left, top, right, bottom } = this.world.border;
        const size = Math.min(200, 0.3 * Math.min(camera.width, camera.height));
        const x = camera.width - size - HUD_MARGIN;
        const y = camera.height - size - HUD_MARGIN;

        if (this.layers.minimapIsDark !== showDarkTheme) this.layers.minimap = null;
        this.layers.minimapIsDark = showDarkTheme;
        this.layers.minimap ||= drawMinimap({
            size,
            scale: this.pixelRatio,
            isDark: showDarkTheme,
            fontFamily: FONT_FAMILY,
        });
        this.drawLayer(this.layers.minimap, () => [x, y]);

        context.globalAlpha = 0.6;
        context.fillStyle = showDarkTheme ? "#9AFF35" : "#88D140";
        for (const cell of ownCells) {
            context.beginPath();
            context.arc(
                x + ((cell.x - left) / (right - left)) * size,
                y + ((cell.y - top) / (bottom - top)) * size,
                Math.max(5, (cell.size / (right - left)) * size),
                0,
                2 * Math.PI
            );
            context.fill();
        }
    }

    drawLayer(canvas, getPosition) {
        const width = canvas.width / this.pixelRatio;
        const height = canvas.height / this.pixelRatio;
        const [x, y] = getPosition(width, height);
        this.context.globalAlpha = 1;
        this.context.drawImage(canvas, x, y, width, height);
    }

    drawScore(score) {
        const { context } = this;
        const text = `fps: ${this.fps}, score: ${Math.floor(score)}`;
        context.font = `bold 20px ${FONT_FAMILY}`;
        context.textAlign = "left";
        context.textBaseline = "middle";
        context.globalAlpha = 0.3;
        context.fillStyle = "#000000";
        context.fillRect(HUD_MARGIN, HUD_MARGIN, context.measureText(text).width + 16, 34);
        context.globalAlpha = 1;
        context.fillStyle = "#FFFFFF";
        context.fillText(text, HUD_MARGIN + 8, HUD_MARGIN + 18);
    }

    drawJoystick({ start, current }) {
        const { context } = this;
        const circle = ({ x, y }, radius, lineWidth) => {
            context.lineWidth = lineWidth;
            context.beginPath();
            context.arc(x, y, radius, 0, 2 * Math.PI);
            context.stroke();
        };
        context.globalAlpha = 1;
        context.strokeStyle = "#0096ff";
        circle(start, 40, 6);
        circle(start, 60, 2);
        circle(current, 40, 2);
    }
}
