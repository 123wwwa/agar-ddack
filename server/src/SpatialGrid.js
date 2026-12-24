"use strict";

/**
 * Splits the map into square buckets so that "what is near this point" only has to look at a few of
 * them instead of at every node. Nodes are stored by the position of their centre.
 */
class SpatialGrid {
    constructor(bucketSize = 500) {
        this.bucketSize = bucketSize;
        this.buckets = new Map();
    }

    key(column, row) {
        return column * 0x10000 + row;
    }

    bucketAt(x, y) {
        const key = this.key(Math.floor(x / this.bucketSize), Math.floor(y / this.bucketSize));
        let bucket = this.buckets.get(key);
        if (!bucket) this.buckets.set(key, (bucket = []));
        return bucket;
    }

    insert(node) {
        const bucket = this.bucketAt(node.position.x, node.position.y);
        node.gridBucket = bucket;
        node.gridIndex = bucket.length;
        bucket.push(node);
    }

    remove(node) {
        const bucket = node.gridBucket;
        if (!bucket) return;
        const last = bucket.pop();
        if (last !== node) {
            bucket[node.gridIndex] = last;
            last.gridIndex = node.gridIndex;
        }
        node.gridBucket = null;
        node.gridIndex = -1;
    }

    /** Has to be called after a node has moved. */
    update(node) {
        if (node.gridBucket === this.bucketAt(node.position.x, node.position.y)) return;
        this.remove(node);
        this.insert(node);
    }

    /** Calls `callback` for every node whose centre is inside the box. */
    forEachIn(box, callback) {
        const firstColumn = Math.floor(box.leftX / this.bucketSize);
        const lastColumn = Math.floor(box.rightX / this.bucketSize);
        const firstRow = Math.floor(box.topY / this.bucketSize);
        const lastRow = Math.floor(box.bottomY / this.bucketSize);

        for (let column = firstColumn; column <= lastColumn; column++) {
            for (let row = firstRow; row <= lastRow; row++) {
                const bucket = this.buckets.get(this.key(column, row));
                if (!bucket) continue;
                for (const node of bucket) {
                    if (node.isInside(box)) callback(node);
                }
            }
        }
    }
}

module.exports = SpatialGrid;
