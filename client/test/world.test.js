import assert from "node:assert/strict";
import { test } from "node:test";
import { Camera } from "../src/game/Camera.js";
import { World } from "../src/game/World.js";

const node = (id, x, size = 40, name = "") => ({
    id,
    x,
    y: 0,
    size,
    color: "#ffffff",
    isSpiked: false,
    isFood: false,
    name,
});
const packet = (more) => ({ eaten: [], nodes: [], removed: [], ...more });

test("cells move smoothly to their new position", () => {
    const world = new World();
    world.update(packet({ nodes: [node(1, 0)] }), 0, 100);
    world.update(packet({ nodes: [node(1, 100)] }), 1000, 100);
    const cell = world.cells.get(1);
    assert.equal(cell.x, 0);
    world.animate(1050, 100);
    assert.equal(cell.x, 50);
    world.animate(2000, 100);
    assert.equal(cell.x, 100);
});

test("an eaten cell moves into its killer and fades out", () => {
    const world = new World();
    world.update(packet({ nodes: [node(1, 0), node(2, 200)] }), 0, 100);
    world.update(packet({ eaten: [{ killerId: 2, id: 1 }], removed: [1] }), 1000, 100);
    assert.equal(world.cells.has(1), false);
    const [cell] = world.fading;
    world.animate(1099, 100);
    assert.ok(cell.x > 190 && cell.isDestroyed);
    world.animate(1100, 100);
    assert.equal(world.fading.size, 0);
});

test("own cells can be announced before or after they become visible", () => {
    const world = new World();
    world.ownIds.add(5);
    assert.deepEqual(world.ownCells, []);
    world.update(packet({ nodes: [node(5, 0)] }), 0, 100);
    assert.equal(world.ownCells.length, 1);
    assert.equal(world.cells.get(5).isOwn, true);
    world.update(packet({ removed: [5] }), 10, 100);
    assert.equal(world.ownCells.length, 0);
    assert.equal(world.ownIds.size, 0);
});

test("bigger cells are drawn last", () => {
    const world = new World();
    world.update(packet({ nodes: [node(1, 0, 90), node(2, 0, 10), node(3, 0, 50)] }), 0, 100);
    assert.deepEqual(
        world.getSortedCells().map((cell) => cell.id),
        [2, 3, 1]
    );
});

test("the camera moves at the same speed at every frame rate", () => {
    const run = (fps) => {
        const camera = new Camera();
        camera.resize(1920, 1080);
        for (let i = 0; i <= fps; i++) {
            camera.target.x = 1000;
            camera.follow([], (i * 1000) / fps);
        }
        return camera.x;
    };
    assert.ok(Math.abs(run(60) - run(144)) < 10, `${run(60)} ${run(144)}`);
});
