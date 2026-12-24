const MAX_ZOOM = 4;

/** Decides which part of the map is visible. */
export class Camera {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.zoom = 1;
        /** The zoom that the user has chosen with the mouse wheel. */
        this.userZoom = 1;
        this.width = 1;
        this.height = 1;
        /** Where to look while the player has no cells. */
        this.target = { x: 0, y: 0, zoom: 1 };
        this.lastUpdate = 0;
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
    }

    /** Makes the first image after a jump show the right place immediately. */
    jumpTo(x, y) {
        this.x = this.target.x = x;
        this.y = this.target.y = y;
    }

    changeZoom(factor) {
        this.userZoom = Math.min(Math.max(this.userZoom * factor, 1), MAX_ZOOM / this.zoom);
    }

    follow(ownCells, now) {
        const frames = Math.min(Math.max((now - this.lastUpdate) / (1000 / 60), 0), 10);
        this.lastUpdate = now;
        // The same speed at every frame rate: `share` of the way remains after 1/60 s
        const smooth = (from, to, share) => to + (from - to) * Math.pow(share, frames);

        if (ownCells.length > 0) {
            let total = 0;
            let x = 0;
            let y = 0;
            for (const cell of ownCells) {
                total += cell.size;
                x += cell.x * cell.size;
                y += cell.y * cell.size;
            }
            this.target.x = x / total;
            this.target.y = y / total;
            this.target.zoom = Math.sqrt(Math.min(64 / total, 1));
        }
        const share = ownCells.length > 0 ? 0.5 : 29 / 30;
        const scale = Math.max(this.height / 1080, this.width / 1920) * this.userZoom;
        this.x = smooth(this.x, this.target.x, share);
        this.y = smooth(this.y, this.target.y, share);
        this.zoom = smooth(this.zoom, this.target.zoom * scale, 0.9);
    }

    isVisible({ x, y, size }) {
        const halfWidth = this.width / 2 / this.zoom + size + 40;
        const halfHeight = this.height / 2 / this.zoom + size + 40;
        return Math.abs(x - this.x) < halfWidth && Math.abs(y - this.y) < halfHeight;
    }

    toWorld(screenX, screenY) {
        return {
            x: (screenX - this.width / 2) / this.zoom + this.x,
            y: (screenY - this.height / 2) / this.zoom + this.y,
        };
    }
}
