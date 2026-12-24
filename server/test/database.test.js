"use strict";

// Needs an empty database with the tables of db/schema.sql:
//   TEST_DB_HOST=127.0.0.1 TEST_DB_USER=... TEST_DB_PASSWORD=... TEST_DB_NAME=... npm test

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Database } = require("../src/database");
const ChatBans = require("../src/ChatBans");

const { TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER, TEST_DB_PASSWORD, TEST_DB_NAME } = process.env;

test(
    "the database stores games, messages and bans",
    { skip: !TEST_DB_HOST && "TEST_DB_HOST is not set" },
    async () => {
        const database = Database.connect({
            host: TEST_DB_HOST,
            port: Number(TEST_DB_PORT) || 3306,
            user: TEST_DB_USER,
            password: TEST_DB_PASSWORD,
            database: TEST_DB_NAME,
            connectionLimit: 5,
        });
        try {
            for (const table of [
                "accounts",
                "games",
                "scoreboard",
                "chat",
                "chatban",
                "reports",
                "suggestions",
            ]) {
                const [{ count }] = await database.pool.query(`SELECT COUNT(*) AS count FROM ${table}`);
                assert.equal(count, 0, `the table ${table} has to be empty`);
            }

            // Everybody dies at the same time
            const games = Array.from({ length: 25 }, (_, i) => ({
                uid: i % 2 ? "test" : "",
                name: `이름😀${i}`,
                color: { r: 255, g: 128, b: 0 },
                exp: 1000 * (i + 1),
                kills: i,
                gamemode: 0,
                playedTime: 5e9,
            }));
            await Promise.all(games.map((game) => database.saveGame(game)));

            const account = { totalExp: 156000, bestExp: 24000, gameplays: 12, kills: 144, level: 15 };
            assert.deepEqual(await database.getAccount("test"), account);
            const history = await database.getGames("test", 5);
            // prettier-ignore
            assert.deepEqual(history.map((game) => game.exp), [24000, 22000, 20000, 18000, 16000]);
            assert.equal(history[0].color, 0xff8000);
            assert.ok(Math.abs(history[0].endTime - Date.now()) < 5000, `end time ${history[0].endTime}`);

            const scores = await database.getDailyScoreboard();
            // prettier-ignore
            assert.deepEqual(scores.map((score) => score.exp), Array.from({ length: 10 }, (_, i) => 25000 - i * 1000));
            assert.equal(scores[0].name, "이름😀24");
            assert.equal((await database.getTopScoreboard(3)).length, 3);

            const person = { address: "::1", name: "a", uid: "", visitorId: "" };
            await database.saveChat({ ...person, message: "가".repeat(400), publicId: 0xffffffff });
            await database.saveReport({ address: "::1", publicId: 0xffffffff, name: "a", message: "가" });
            await database.saveSuggestion({ ...person, content: "x'; DROP TABLE chat; --" });

            await database.pool.query(
                `INSERT INTO chatban (ip, startTime, endTime) VALUES
                ('1.2.3.4', UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL 1 DAY),
                ('5.6.7.8', UTC_TIMESTAMP(), UTC_TIMESTAMP() - INTERVAL 1 DAY)`
            );
            const bans = new ChatBans(database);
            await bans.refresh();
            assert.equal(bans.isBanned({ address: "1.2.3.4", uid: "", visitorId: "" }), true);
            assert.equal(bans.isBanned({ address: "5.6.7.8", uid: "", visitorId: "" }), false);
        } finally {
            await database.close();
        }
    }
);
