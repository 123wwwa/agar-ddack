const MAX_SKINS = 200;
const MAX_LABELS = 600;
const SKIN_SIZE = 512;

/** A map that forgets the entries that have not been used for the longest time. */
class RecentMap {
    constructor(limit) {
        this.limit = limit;
        this.entries = new Map();
    }

    get(key, create) {
        let value = this.entries.get(key);
        if (value === undefined) value = create();
        else this.entries.delete(key);
        this.entries.set(key, value); // Moves the entry to the end
        if (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value);
        return value;
    }

    clear() {
        this.entries.clear();
    }
}

function createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    return canvas;
}

export function loadImage(url) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    return image;
}

export const isLoaded = (image) => image.complete && image.naturalWidth > 0;

/** Skins that are already cut to a circle, which is much faster than clipping them in every frame. */
export class SkinCache {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
        this.skins = new RecentMap(MAX_SKINS);
    }

    /** The image, or null as long as it is not available. */
    get(name) {
        return this.skins.get(name, () => this.load(name)).canvas;
    }

    load(name) {
        const skin = { canvas: null };
        const image = loadImage(`${this.baseUrl}/${name}.webp`);
        image.onload = () => {
            const canvas = createCanvas(SKIN_SIZE, SKIN_SIZE);
            const context = canvas.getContext("2d");
            context.arc(SKIN_SIZE / 2, SKIN_SIZE / 2, SKIN_SIZE / 2, 0, 2 * Math.PI);
            context.clip();
            context.drawImage(image, 0, 0, SKIN_SIZE, SKIN_SIZE);
            skin.canvas = canvas;
        };
        return skin;
    }
}

/**
 * Texts on the map. Drawing text is slow, so every text is drawn once and then used as an image.
 * To keep the images while cells grow and the camera zooms, there are only a few font sizes.
 */
export class LabelCache {
    constructor(fontFamily) {
        this.fontFamily = fontFamily;
        this.labels = new RecentMap(MAX_LABELS);
    }

    clear() {
        this.labels.clear();
    }

    /** Draws the text around (x, y). `size` is in units of the map, `scale` in pixels per unit. */
    draw(context, text, x, y, size, scale) {
        const step = Math.min(Math.max(Math.ceil(Math.log2(size * scale) * 2), 6), 16);
        const canvas = this.labels.get(`${step} ${text}`, () => this.render(text, 2 ** (step / 2)));
        const height = size * 1.2;
        const width = (canvas.width / canvas.height) * height;
        context.drawImage(canvas, x - width / 2, y - height / 2, width, height);
    }

    render(text, fontSize) {
        const font = `bold ${fontSize}px ${this.fontFamily}`;
        const canvas = createCanvas(1, fontSize * 1.2);
        const context = canvas.getContext("2d");
        context.font = font;
        canvas.width = Math.ceil(context.measureText(text).width + fontSize * 0.2);

        // Changing the size of a canvas resets its context
        context.font = font;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "#e3dfd3";
        context.fillText(text, canvas.width / 2, canvas.height / 2);
        return canvas;
    }
}
