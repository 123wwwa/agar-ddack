import { displayName, skinOf } from "@agarddack/shared";

const VIRUS_POINTS = 30;
const VIRUS_SPIKE = 5;
const MIN_POINTS = 10;
const MAX_POINTS = 120;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Everything on the map: players, food, viruses and ejected mass. */
export class Cell {
    constructor({ id, x, y, size, color, isSpiked, isFood, name }, now) {
        this.id = id;
        this.color = color;
        this.isSpiked = isSpiked;
        this.isFood = isFood;
        this.isOwn = false;
        this.isDestroyed = false;
        this.name = displayName(name);
        this.skin = skinOf(name);

        // Position on the screen, between the last two positions of the server
        this.x = this.fromX = this.toX = x;
        this.y = this.fromY = this.toY = y;
        this.size = this.fromSize = this.toSize = size;
        this.movedAt = now;

        // Only used while the outline wobbles
        this.radii = [];
        this.speeds = [];
    }

    moveTo(x, y, size, now, duration) {
        this.animate(now, duration);
        this.fromX = this.x;
        this.fromY = this.y;
        this.fromSize = this.size;
        this.toX = x;
        this.toY = y;
        this.toSize = size;
        this.movedAt = now;
    }

    /** Moves the cell to where it belongs at this time. Returns the progress from 0 to 1. */
    animate(now, duration) {
        const progress = clamp((now - this.movedAt) / duration, 0, 1);
        this.x = this.fromX + (this.toX - this.fromX) * progress;
        this.y = this.fromY + (this.toY - this.fromY) * progress;
        this.size = this.fromSize + (this.toSize - this.fromSize) * progress;
        return progress;
    }

    get mass() {
        return (this.size * this.size) / 100;
    }

    /** Lets every point of the outline swing a bit, and keeps it inside of the map. */
    wobble(zoom, border) {
        const count = this.isSpiked
            ? VIRUS_POINTS
            : Math.round(clamp(this.size * zoom, MIN_POINTS, MAX_POINTS));
        this.resizeOutline(count);

        const { radii, speeds } = this;
        const step = (2 * Math.PI) / count;
        for (let i = 0; i < count; i++) {
            const before = (i + count - 1) % count;
            const after = (i + 1) % count;
            const speed = clamp((speeds[i] + Math.random() - 0.5) * 0.7, -10, 10);
            speeds[i] = (speeds[before] + speeds[after] + 8 * speed) / 10;

            const x = this.x + Math.cos(step * i) * radii[i];
            const y = this.y + Math.sin(step * i) * radii[i];
            if (x < border.left || x > border.right || y < border.top || y > border.bottom) {
                speeds[i] = Math.min(speeds[i], 0) - 1;
            }

            const radius = (12 * Math.max(0, radii[i] + speeds[i]) + this.size) / 13;
            radii[i] = (radii[before] + radii[after] + 8 * radius) / 10;
        }
    }

    resizeOutline(count) {
        const { radii, speeds } = this;
        if (radii.length === count) return;
        while (radii.length > count) {
            radii.pop();
            speeds.pop();
        }
        while (radii.length < count) {
            radii.push(this.size);
            speeds.push(0);
        }
    }

    /** Adds the wobbling outline to the current path. */
    traceOutline(context) {
        const step = (2 * Math.PI) / this.radii.length;
        for (let i = 0; i < this.radii.length; i++) {
            const radius = this.radii[i] + (this.isSpiked && i % 2 === 0 ? VIRUS_SPIKE : 0);
            context.lineTo(this.x + Math.cos(step * i) * radius, this.y + Math.sin(step * i) * radius);
        }
        context.closePath();
    }
}
