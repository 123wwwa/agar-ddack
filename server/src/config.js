"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ini = require("ini");

const SERVER_ROOT = path.join(__dirname, "..");
const CONFIG_DIR = path.join(SERVER_ROOT, "config");

/** Reads `server/.env` (if it exists) into process.env. Real environment variables win. */
function loadEnvFile(file = path.join(SERVER_ROOT, ".env")) {
    if (fs.existsSync(file)) process.loadEnvFile(file);
}

const list = (value) =>
    (value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

/** Everything that differs per installation, or that is secret, comes from the environment. */
function readEnvironment(env = process.env) {
    return {
        corsOrigins: list(env.CORS_ORIGINS || "http://localhost:3000"),
        // Number of reverse proxies in front of the server, needed to find the real address of a client
        trustedProxies: Number(env.TRUSTED_PROXIES) || 0,
        // Random per process if it is not set: block lists then stop matching after a restart
        publicIdSecret: env.PUBLIC_ID_SECRET || "",
        firebaseProjectId: env.FIREBASE_PROJECT_ID || "",
        skinsDir: path.resolve(SERVER_ROOT, env.SKINS_DIR || "data/skins"),
        pendingSkinsDir: path.resolve(SERVER_ROOT, env.PENDING_SKINS_DIR || "data/skins-pending"),
        tls:
            env.TLS_CERT_FILE && env.TLS_KEY_FILE ? { cert: env.TLS_CERT_FILE, key: env.TLS_KEY_FILE } : null,
        database: env.DB_HOST
            ? {
                  host: env.DB_HOST,
                  port: Number(env.DB_PORT) || 3306,
                  user: env.DB_USER,
                  password: env.DB_PASSWORD,
                  database: env.DB_NAME || "agar",
                  connectionLimit: Number(env.DB_CONNECTION_LIMIT) || 5,
              }
            : null,
    };
}

/** Options for https.createServer, or null if TLS is not configured. */
function readTlsOptions(tls) {
    return tls ? { cert: fs.readFileSync(tls.cert), key: fs.readFileSync(tls.key) } : null;
}

/** Turns the strings of an ini file into numbers and booleans. */
function parseValue(value) {
    if (typeof value !== "string") return value;
    const text = value.trim();
    if (text !== "" && !Number.isNaN(Number(text))) return Number(text);
    return text;
}

/**
 * Returns `defaults` overridden by the ini file. The file is created if it does not exist, unknown
 * keys are reported and ignored, and so are values of the wrong type.
 */
function loadIni(name, defaults, directory = CONFIG_DIR) {
    const file = path.join(directory, name);
    const config = { ...defaults };

    let text;
    try {
        text = fs.readFileSync(file, "utf8");
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
        console.log(`[Config] ${name} not found, creating it with the default values`);
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(file, ini.stringify(defaults, { whitespace: true }));
        return config;
    }

    for (const [key, raw] of Object.entries(ini.parse(text))) {
        const value = parseValue(raw);
        if (!(key in defaults)) {
            console.warn(`[Config] ${name}: ignoring unknown option "${key}"`);
        } else if (typeof value !== typeof defaults[key]) {
            console.warn(
                `[Config] ${name}: "${key}" has to be a ${typeof defaults[key]}, using ${defaults[key]}`
            );
        } else {
            config[key] = value;
        }
    }
    return config;
}

module.exports = { SERVER_ROOT, CONFIG_DIR, loadEnvFile, readEnvironment, readTlsOptions, loadIni };
