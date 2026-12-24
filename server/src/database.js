"use strict";

const { accountLevel } = require("@agarddack/shared");

/** Number of games that are kept per day. */
const DAILY_SCOREBOARD_SIZE = 10;

const EMPTY_ACCOUNT = Object.freeze({ level: 0, totalExp: 0, bestExp: 0, gameplays: 0, kills: 0 });

const today = () => new Date().toISOString().slice(0, 10);

/** Stores accounts, scores and chat logs in MariaDB. The tables are defined in db/schema.sql. */
class Database {
    constructor(pool) {
        this.pool = pool;
        this.lastSave = Promise.resolve();
    }

    static connect(options) {
        const mariadb = require("mariadb");
        return new Database(
            // bigint and decimal columns (sums of experience) fit into a number
            mariadb.createPool({ ...options, bigIntAsNumber: true, decimalAsNumber: true, dateStrings: true })
        );
    }

    async getAccount(uid) {
        const [row] = await this.pool.query(
            "SELECT totalExp, bestExp, gameplays, kills FROM accounts WHERE uid = ?",
            [uid]
        );
        return row ? { ...row, level: accountLevel(row.totalExp) } : { ...EMPTY_ACCOUNT };
    }

    /**
     * Adds the result of one life to the account of the player and to the scoreboard of today.
     * Many players can die at the same moment. Their results are stored one after the other,
     * because parallel transactions on the scoreboard would run into deadlocks.
     */
    saveGame(game) {
        const save = this.lastSave.then(() => this.storeGame(game));
        this.lastSave = save.catch(() => {}); // The caller handles the error
        return save;
    }

    async storeGame({ uid, name, color, exp, kills, gamemode, playedTime }) {
        const date = today();
        const connection = await this.pool.getConnection();
        try {
            await connection.beginTransaction();
            if (uid) {
                await connection.query(
                    `INSERT INTO accounts (uid, totalExp, bestExp, gameplays, kills) VALUES (?, ?, ?, 1, ?)
                     ON DUPLICATE KEY UPDATE
                        totalExp = totalExp + VALUES(totalExp),
                        bestExp = GREATEST(bestExp, VALUES(bestExp)),
                        gameplays = gameplays + 1,
                        kills = kills + VALUES(kills)`,
                    [uid, exp, exp, kills]
                );
                await connection.query(
                    `INSERT INTO games (uid, endTime, name, color, exp, kills, gamemode, playedtime)
                     VALUES (?, UTC_TIMESTAMP(), ?, ?, ?, ?, ?, ?)`,
                    [uid, name, (color.r << 16) | (color.g << 8) | color.b, exp, kills, gamemode, playedTime]
                );
            }
            await connection.query(
                `INSERT INTO scoreboard (date, uid, exp, kills, name, gamemode, playedtime)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [date, uid, exp, kills, name, gamemode, playedTime]
            );
            await connection.query(
                `DELETE FROM scoreboard WHERE date = ? AND id NOT IN (
                    SELECT id FROM (
                        SELECT id FROM scoreboard WHERE date = ? ORDER BY exp DESC, id LIMIT ?
                    ) AS best
                )`,
                [date, date, DAILY_SCOREBOARD_SIZE]
            );
            await connection.commit();
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    /** The last games of an account, newest one first. */
    getGames(uid, limit) {
        return this.pool.query(
            `SELECT id, UNIX_TIMESTAMP(CONVERT_TZ(endTime, '+00:00', @@session.time_zone)) * 1000 AS endTime,
                    name, color, exp, kills, gamemode, playedtime
             FROM games WHERE uid = ? ORDER BY id DESC LIMIT ?`,
            [uid, limit]
        );
    }

    getDailyScoreboard() {
        return this.pool.query(
            "SELECT date, uid, exp, kills, name, gamemode, playedtime FROM scoreboard WHERE date = ? ORDER BY exp DESC, id",
            [today()]
        );
    }

    getTopScoreboard(limit) {
        return this.pool.query(
            "SELECT date, uid, exp, kills, name, gamemode, playedtime FROM scoreboard ORDER BY exp DESC, id LIMIT ?",
            [limit]
        );
    }

    getActiveChatBans() {
        return this.pool.query("SELECT ip, uid, visitorId FROM chatban WHERE endTime > UTC_TIMESTAMP()");
    }

    saveChat({ address, name, message, uid, visitorId, publicId }) {
        return this.pool.query(
            `INSERT INTO chat (date, ip, name, message, uid, visitorId, publicId)
             VALUES (UTC_TIMESTAMP(), ?, ?, ?, ?, ?, ?)`,
            [address, name, message, uid, visitorId, publicId]
        );
    }

    /** `publicId` belongs to the author of the message. The table `chat` has the details. */
    saveReport({ address, publicId, name, message }) {
        return this.pool.query(
            "INSERT INTO reports (date, reporterIp, publicId, name, message) VALUES (UTC_TIMESTAMP(), ?, ?, ?, ?)",
            [address, publicId, name, message]
        );
    }

    saveSuggestion({ address, name, content, uid, visitorId }) {
        return this.pool.query(
            `INSERT INTO suggestions (date, rawIp, content, name, uid, visitorId)
             VALUES (UTC_TIMESTAMP(), ?, ?, ?, ?, ?)`,
            [address, content, name, uid, visitorId]
        );
    }

    async close() {
        await this.lastSave;
        await this.pool.end();
    }
}

/** Used when no database is configured: the game works, but nothing is remembered. */
class NoDatabase {
    async getAccount() {
        return { ...EMPTY_ACCOUNT };
    }
    async saveGame() {}
    async getGames() {
        return [];
    }
    async getDailyScoreboard() {
        return [];
    }
    async getTopScoreboard() {
        return [];
    }
    async getActiveChatBans() {
        return [];
    }
    async saveChat() {}
    async saveReport() {}
    async saveSuggestion() {}
    async close() {}
}

module.exports = { Database, NoDatabase };
