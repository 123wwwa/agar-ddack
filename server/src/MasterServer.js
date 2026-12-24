"use strict";

const http = require("node:http");
const https = require("node:https");
const { GameServer, DEFAULT_CONFIG } = require("./GameServer");
const { loadIni } = require("./config");
const { createApp } = require("./web/app");

/** Defaults of masterserver.ini. */
const DEFAULT_MASTER_CONFIG = Object.freeze({
    serverPort: 3001, // Port of the HTTP API
    gameServerPort: 4500, // The game server with the id 1 uses this port, the next ones the ports after it
    gameServers: 1, // Game servers to start. Their settings are in gameserver<id>.ini
    publicGameUrl: "", // Address of a game server for clients, e.g. wss://game.example.com/{id} or wss://example.com:{port}
});

/** Runs the game servers and the HTTP API, which tells clients how to reach them. */
class MasterServer {
    constructor(services, config = loadIni("masterserver.ini", DEFAULT_MASTER_CONFIG)) {
        this.services = services;
        this.config = config;
        this.gameServers = new Map(); // id -> GameServer
        this.lastId = 0;
    }

    getName() {
        return "[Master]";
    }

    async start() {
        await this.services.chatBans.start();
        for (let i = 0; i < this.config.gameServers; i++) await this.createServer();

        const app = createApp(this, this.services);
        const { tls } = this.services;
        this.httpServer = tls ? https.createServer(tls, app) : http.createServer(app);
        await new Promise((resolve, reject) => {
            this.httpServer.once("error", reject);
            this.httpServer.listen(this.config.serverPort, resolve);
        });
        console.log(`${this.getName()} HTTP API listening on port ${this.httpServer.address().port}`);
    }

    async stop() {
        this.services.chatBans.stop();
        await Promise.all([...this.gameServers.keys()].map((id) => this.removeServer(id)));
        await new Promise((resolve) => this.httpServer.close(resolve));
        await this.services.database.close();
    }

    async createServer(gameMode) {
        const id = ++this.lastId;
        const config = loadIni(`gameserver${id}.ini`, DEFAULT_CONFIG);
        if (gameMode !== undefined) config.serverGamemode = gameMode;

        const port = this.config.gameServerPort + id - 1;
        const gameServer = new GameServer({ id, config, port, services: this.services });
        await gameServer.start();
        this.gameServers.set(id, gameServer);
        return gameServer;
    }

    async removeServer(id) {
        const gameServer = this.gameServers.get(id);
        if (!gameServer) return false;
        this.gameServers.delete(id);
        await gameServer.stop();
        return true;
    }

    /** What clients need to know to pick a server. */
    listServers() {
        return [...this.gameServers.values()].map((server) => ({
            id: server.id,
            port: server.port,
            // Without a configured address, clients use the host of the API together with the port
            url: this.config.publicGameUrl.replace("{id}", server.id).replace("{port}", server.port) || null,
            gameMode: server.gameMode.name,
            players: server.humanCount,
            maxPlayers: server.config.serverMaxConnections,
        }));
    }
}

module.exports = { MasterServer, DEFAULT_MASTER_CONFIG };
