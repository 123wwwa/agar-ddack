"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
    LEVEL_THRESHOLDS,
    levelFromExp,
    levelProgress,
    accountLevel,
    accountProgress,
} = require("@agarddack/shared");

test("the in-game level rises with the experience", () => {
    assert.equal(levelFromExp(0), 0);
    assert.equal(levelFromExp(LEVEL_THRESHOLDS[0]), 0);
    assert.equal(levelFromExp(LEVEL_THRESHOLDS[0] + 1), 1);
    assert.equal(levelFromExp(Infinity), LEVEL_THRESHOLDS.length);
    for (let i = 1; i < LEVEL_THRESHOLDS.length; i++)
        assert.ok(LEVEL_THRESHOLDS[i] > LEVEL_THRESHOLDS[i - 1]);
});

test("a lot of experience can skip several levels at once", () => {
    assert.equal(levelFromExp(LEVEL_THRESHOLDS[41] + 1), 42);
});

test("the progress stays between 0 and 100 percent", () => {
    for (let exp = 0; exp < 2e6; exp += 997) {
        const { percent } = levelProgress(exp);
        assert.ok(percent >= 0 && percent <= 100);
    }
});

test("the account level follows the tiers", () => {
    const cases = [
        [0, 0],
        [9999, 0],
        [10000, 1],
        [999999, 99],
        [1000000, 100],
        [3500000, 200],
        [8500000, 300],
        [23500000, 500],
        [43500000, 700],
        [73500000, 900],
        [93500000, 1000],
        [93800000, 1001],
    ];
    for (const [exp, level] of cases) assert.equal(accountLevel(exp), level, `${exp} experience`);
    assert.deepEqual(accountProgress(15000), { level: 1, percent: 50 });
    assert.deepEqual(accountProgress(undefined), { level: 0, percent: 0 });
});
