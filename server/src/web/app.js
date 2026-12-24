"use strict";

const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const { clientAddress } = require("../network");
const { cleanText } = require("../PacketHandler");
const { createSkinStore } = require("./skins");

const SCOREBOARD_SIZE = 100;
const GAME_HISTORY_SIZE = 20;
const MAX_SUGGESTION_LENGTH = 300;

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

/** At most `limit` requests per IP address and window. */
const limiter = (limit, windowMs) =>
    rateLimit({
        limit,
        windowMs,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: "Too many requests" },
    });

/** The HTTP API that the web client uses. `masterServer` only has to know its game servers. */
function createApp(masterServer, services) {
    const { database, verifyToken, trustedProxies, corsOrigins, skinsDir, pendingSkinsDir } = services;
    const skins = createSkinStore({ skinsDir, pendingSkinsDir });

    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy", trustedProxies);
    app.use((_request, response, next) => {
        response.set("X-Content-Type-Options", "nosniff");
        next();
    });
    app.use(cors({ origin: corsOrigins.includes("*") ? "*" : corsOrigins, maxAge: 86400 }));
    app.use(express.json({ limit: "10kb" }));

    /** The uid of the account that the request belongs to, or "" for guests. */
    const authenticate = (request) => {
        const [scheme, token] = (request.get("Authorization") || "").split(" ");
        return scheme === "Bearer" ? verifyToken(token) : "";
    };

    // Skins never change without getting a new upload, so browsers can keep them for a while
    app.use(
        "/skins",
        express.static(skinsDir, { index: false, redirect: false, maxAge: "1h", setHeaders: allowAnyOrigin })
    );

    app.use("/api", limiter(300, 60 * 1000));

    app.get("/api/servers", (_request, response) => {
        response.json(masterServer.listServers());
    });

    app.get("/api/accounts/:uid", async (request, response) => {
        response.json(await database.getAccount(request.params.uid.slice(0, 128)));
    });

    app.get("/api/accounts/:uid/games", async (request, response) => {
        response.json(await database.getGames(request.params.uid.slice(0, 128), GAME_HISTORY_SIZE));
    });

    app.get("/api/scoreboard", async (_request, response) => {
        response.json(await database.getTopScoreboard(SCOREBOARD_SIZE));
    });

    app.get("/api/scoreboard/today", async (_request, response) => {
        response.json(await database.getDailyScoreboard());
    });

    app.get("/api/skins", async (_request, response) => {
        response.json(await skins.list());
    });

    app.get("/api/skins/:uid", async (request, response) => {
        response.json(await skins.list(request.params.uid));
    });

    app.post("/api/skins", limiter(20, 60 * 60 * 1000), async (request, response) => {
        const uid = await authenticate(request);
        if (!uid) throw new HttpError(401, "Sign in to upload skins");
        const { name, isPublic } = await skins.receive(request, response, uid);
        response.status(201).json({ name, isPublic });
    });

    app.post("/api/reports", limiter(20, 60 * 60 * 1000), async (request, response) => {
        const { publicId, name, message } = request.body || {};
        if (!Number.isInteger(publicId) || publicId < 0 || publicId > 0xffffffff) {
            throw new HttpError(400, "The report does not belong to a player");
        }
        if (typeof message !== "string" || !message) throw new HttpError(400, "The report has no message");
        await database.saveReport({
            address: clientAddress(request, trustedProxies),
            publicId,
            name: typeof name === "string" ? name.slice(0, 100) : "",
            message: message.slice(0, 400),
        });
        response.sendStatus(204);
    });

    app.post("/api/suggestions", limiter(5, 60 * 60 * 1000), async (request, response) => {
        const { content, name, visitorId } = request.body || {};
        const text = typeof content === "string" ? cleanText(content.replace(/\s+/g, " ")) : "";
        if (!text) throw new HttpError(400, "The suggestion is empty");
        await database.saveSuggestion({
            address: clientAddress(request, trustedProxies),
            name: typeof name === "string" ? cleanText(name).slice(0, 50) : "",
            content: text.slice(0, MAX_SUGGESTION_LENGTH),
            uid: await authenticate(request),
            visitorId: typeof visitorId === "string" && /^[\w-]{1,64}$/.test(visitorId) ? visitorId : "",
        });
        response.sendStatus(204);
    });

    app.use((_request, _response, next) => next(new HttpError(404, "Not found")));

    // Express recognises error handlers by their four parameters
    app.use((error, _request, response, _next) => {
        const status = error.status || error.statusCode || 500;
        if (status >= 500) console.error("[Web]", error);
        response.status(status).json({ error: status >= 500 ? "Internal server error" : error.message });
    });

    return app;
}

/** The game draws skins on a canvas, which needs CORS headers even for cached responses. */
function allowAnyOrigin(response) {
    response.set("Access-Control-Allow-Origin", "*");
    response.set("Cross-Origin-Resource-Policy", "cross-origin");
}

module.exports = { createApp };
