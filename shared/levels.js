"use strict";

/*
 * There are two kinds of level:
 *  - the in-game level, which starts from 0 on every life and depends on the experience of that life
 *  - the account level, which depends on the experience collected over all lives
 */

/** Growth of the in-game level: levels below `until` need `base * level ^ power` experience each. */
const IN_GAME_CURVE = [
    { until: 100, base: 55, power: 0.35 },
    { until: 200, base: 65, power: 0.45 },
    { until: 300, base: 75, power: 0.5 },
    { until: 500, base: 75, power: 0.6 },
    { until: 900, base: 75, power: 0.65 },
];

/** LEVEL_THRESHOLDS[n] is the total experience at which in-game level n + 1 starts. */
const LEVEL_THRESHOLDS = (() => {
    const thresholds = [];
    let level = 1;
    let total = 0;
    for (const { until, base, power } of IN_GAME_CURVE) {
        for (; level < until; level++) {
            total += Math.floor(base * Math.pow(level, power));
            thresholds.push(total);
        }
    }
    return Object.freeze(thresholds);
})();

/** In-game level for the experience of one life (binary search over the thresholds). */
function levelFromExp(exp) {
    let low = 0;
    let high = LEVEL_THRESHOLDS.length;
    while (low < high) {
        const middle = (low + high) >> 1;
        if (LEVEL_THRESHOLDS[middle] < exp) low = middle + 1;
        else high = middle;
    }
    return low;
}

/** Level, and progress towards the next one (0-100), for the experience bar. */
function levelProgress(exp) {
    const level = levelFromExp(exp);
    if (level >= LEVEL_THRESHOLDS.length) return { level, percent: 100 };
    const start = level === 0 ? 0 : LEVEL_THRESHOLDS[level - 1];
    const needed = LEVEL_THRESHOLDS[level] - start;
    return { level, percent: Math.max(0, Math.min(100, Math.ceil(((exp - start) / needed) * 100))) };
}

/** Account level tiers: `levels` levels that cost `cost` experience each. */
const ACCOUNT_TIERS = [
    { levels: 100, cost: 10000 },
    { levels: 100, cost: 25000 },
    { levels: 100, cost: 50000 },
    { levels: 200, cost: 75000 },
    { levels: 200, cost: 100000 },
    { levels: 200, cost: 150000 },
    { levels: 100, cost: 200000 },
    { levels: Infinity, cost: 300000 },
];

/** Account level, and progress towards the next one (0-100), for the experience of an account. */
function accountProgress(totalExp) {
    let remaining = Math.max(0, Number(totalExp) || 0);
    let level = 0;
    for (const { levels, cost } of ACCOUNT_TIERS) {
        if (remaining < levels * cost) {
            level += Math.floor(remaining / cost);
            return { level, percent: Math.floor(((remaining % cost) / cost) * 100) };
        }
        remaining -= levels * cost;
        level += levels;
    }
    /* c8 ignore next */
    return { level, percent: 100 };
}

const accountLevel = (totalExp) => accountProgress(totalExp).level;

module.exports = { LEVEL_THRESHOLDS, levelFromExp, levelProgress, accountLevel, accountProgress };
