-- Tables of 아가딱 (MariaDB 10.5 or newer).
--
--   CREATE DATABASE agar CHARACTER SET utf8mb4;
--   mariadb agar < server/db/schema.sql

-- One row per Google account that has finished at least one game. The level is derived from totalExp.
CREATE TABLE IF NOT EXISTS accounts (
    uid       VARCHAR(128)    NOT NULL PRIMARY KEY,
    totalExp  BIGINT UNSIGNED NOT NULL DEFAULT 0,
    bestExp   BIGINT UNSIGNED NOT NULL DEFAULT 0,
    gameplays INT UNSIGNED    NOT NULL DEFAULT 0,
    kills     INT UNSIGNED    NOT NULL DEFAULT 0
) DEFAULT CHARSET = utf8mb4;

-- The ten best games of every day. uid is empty for players without an account.
CREATE TABLE IF NOT EXISTS scoreboard (
    id         INT UNSIGNED    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    date       DATE            NOT NULL,
    uid        VARCHAR(128)    NOT NULL DEFAULT '',
    exp        BIGINT UNSIGNED NOT NULL,
    kills      INT UNSIGNED    NOT NULL DEFAULT 0,
    name       VARCHAR(100)    NOT NULL DEFAULT '',
    gamemode   INT UNSIGNED    NOT NULL DEFAULT 0,
    playedtime BIGINT UNSIGNED NOT NULL DEFAULT 0, -- milliseconds
    INDEX scoreboard_day (date, exp),
    INDEX scoreboard_exp (exp)
) DEFAULT CHARSET = utf8mb4;

-- Every finished game of a player with an account, for the profile page. color is 0xRRGGBB.
CREATE TABLE IF NOT EXISTS games (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    uid        VARCHAR(128)    NOT NULL,
    endTime    DATETIME        NOT NULL,
    name       VARCHAR(100)    NOT NULL DEFAULT '',
    color      INT UNSIGNED    NOT NULL DEFAULT 0,
    exp        BIGINT UNSIGNED NOT NULL,
    kills      INT UNSIGNED    NOT NULL DEFAULT 0,
    gamemode   INT UNSIGNED    NOT NULL DEFAULT 0,
    playedtime BIGINT UNSIGNED NOT NULL DEFAULT 0, -- milliseconds
    INDEX games_uid (uid, id)
) DEFAULT CHARSET = utf8mb4;

-- Personal data: chat logs for moderation. Delete old rows regularly, for example with
--   DELETE FROM chat WHERE date < UTC_TIMESTAMP() - INTERVAL 30 DAY;
CREATE TABLE IF NOT EXISTS chat (
    id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    date      DATETIME        NOT NULL,
    ip        VARCHAR(45)     NOT NULL,
    name      VARCHAR(100)    NOT NULL DEFAULT '',
    message   VARCHAR(400)    NOT NULL,
    uid       VARCHAR(128)    NOT NULL DEFAULT '',
    visitorId VARCHAR(64)     NOT NULL DEFAULT '',
    publicId  INT UNSIGNED    NOT NULL DEFAULT 0, -- the id that chat reports contain
    INDEX chat_date (date),
    INDEX chat_public_id (publicId)
) DEFAULT CHARSET = utf8mb4;

-- Personal data: messages that players have reported. To see who wrote them:
--   SELECT DISTINCT chat.* FROM reports JOIN chat USING (publicId, message);
CREATE TABLE IF NOT EXISTS reports (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    date       DATETIME     NOT NULL,
    reporterIp VARCHAR(45)  NOT NULL,
    publicId   INT UNSIGNED NOT NULL,
    name       VARCHAR(100) NOT NULL DEFAULT '',
    message    VARCHAR(400) NOT NULL
) DEFAULT CHARSET = utf8mb4;

-- Personal data: people who are not allowed to chat until endTime. Any matching column is enough.
CREATE TABLE IF NOT EXISTS chatban (
    id        INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    ip        VARCHAR(45)  NOT NULL DEFAULT '',
    uid       VARCHAR(128) NOT NULL DEFAULT '',
    visitorId VARCHAR(64)  NOT NULL DEFAULT '',
    startTime DATETIME     NOT NULL,
    endTime   DATETIME     NOT NULL,
    reason    VARCHAR(255) NOT NULL DEFAULT '',
    INDEX chatban_end (endTime)
) DEFAULT CHARSET = utf8mb4;

-- Personal data: messages from the suggestion page.
CREATE TABLE IF NOT EXISTS suggestions (
    id        INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    date      DATETIME     NOT NULL,
    rawIp     VARCHAR(45)  NOT NULL,
    content   VARCHAR(600) NOT NULL,
    name      VARCHAR(100) NOT NULL DEFAULT '',
    uid       VARCHAR(128) NOT NULL DEFAULT '',
    visitorId VARCHAR(64)  NOT NULL DEFAULT ''
) DEFAULT CHARSET = utf8mb4;
