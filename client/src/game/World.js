import { Cell } from "./Cell.js";

/** What the server has told the client about the map. */
export class World {
    constructor() {
        this.border = { left: 0, top: 0, right: 0, bottom: 0 };
        /** @type {Map<number, Cell>} */
        this.cells = new Map();
        /** Cells that were eaten or have left the view, and fade out. */
        this.fading = new Set();
        /** Ids of the cells that the player controls. They can arrive before the cells do. */
        this.ownIds = new Set();
        this.isSorted = true;
        this.sortedCells = [];
    }

    clear() {
        this.cells.clear();
        this.fading.clear();
        this.ownIds.clear();
        this.isSorted = false;
    }

    get ownCells() {
        const cells = [];
        for (const id of this.ownIds) {
            const cell = this.cells.get(id);
            if (cell) cells.push(cell);
        }
        return cells;
    }

    /** Applies an UPDATE_NODES packet. */
    update({ eaten, nodes, removed }, now, duration) {
        for (const { killerId, id } of eaten) {
            const cell = this.cells.get(id);
            const killer = this.cells.get(killerId);
            // The cell slides into the one that has eaten it
            if (cell && killer) cell.moveTo(killer.x, killer.y, cell.size, now, duration);
        }

        for (const node of nodes) {
            const cell = this.cells.get(node.id);
            if (cell) {
                cell.moveTo(node.x, node.y, node.size, now, duration);
                cell.color = node.color;
                cell.isSpiked = node.isSpiked;
            } else {
                this.cells.set(node.id, new Cell(node, now));
            }
        }

        for (const id of removed) this.remove(id, now, duration);
        for (const id of this.ownIds) {
            const cell = this.cells.get(id);
            if (cell) cell.isOwn = true;
        }
        this.isSorted = false;
    }

    remove(id, now, duration) {
        const cell = this.cells.get(id);
        this.cells.delete(id);
        this.ownIds.delete(id);
        if (!cell) return;
        if (cell.movedAt !== now) cell.moveTo(cell.toX, cell.toY, cell.toSize, now, duration);
        cell.isDestroyed = true;
        this.fading.add(cell);
    }

    /** Moves all cells to where they belong at this time. */
    animate(now, duration) {
        for (const cell of this.cells.values()) cell.animate(now, duration);
        for (const cell of this.fading) {
            if (cell.animate(now, duration) === 1) this.fading.delete(cell);
        }
    }

    /** All cells, small ones first, so that big cells cover them. */
    getSortedCells() {
        if (!this.isSorted) {
            this.sortedCells = [...this.cells.values()].sort((a, b) => a.toSize - b.toSize || a.id - b.id);
            this.isSorted = true;
        }
        return this.sortedCells;
    }
}
