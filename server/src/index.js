"use strict";

const readline = require("node:readline");
const { loadEnvFile, readEnvironment, readTlsOptions } = require("./config");
const { createPublicIds } = require("./identity");
const { createTokenVerifier } = require("./auth");
const { Database, NoDatabase } = require("./database");
const ChatBans = require("./ChatBans");
const { MasterServer } = require("./MasterServer");
const { Console } = require("./commands");

const HELP = `Usage: node src/index.js [options]
    --noconsole   Do not read commands from the standard input
    --help        Show this help

The settings are in config/*.ini and .env (see .env.example).`;

function createServices(environment) {
    const database = environment.database ? Database.connect(environment.database) : new NoDatabase();
    if (!environment.database)
        console.log("[Master] DB_HOST is not set: scores and chat logs are not stored");
    if (!environment.firebaseProjectId)
        console.log("[Master] FIREBASE_PROJECT_ID is not set: nobody can sign in");

    return {
        database,
        chatBans: new ChatBans(database),
        verifyToken: createTokenVerifier(environment.firebaseProjectId),
        publicId: createPublicIds(environment.publicIdSecret),
        tls: readTlsOptions(environment.tls),
        trustedProxies: environment.trustedProxies,
        corsOrigins: environment.corsOrigins,
        skinsDir: environment.skinsDir,
        pendingSkinsDir: environment.pendingSkinsDir,
    };
}

function startConsole(masterServer, shutDown) {
    const commands = new Console(masterServer);
    const input = readline.createInterface({ input: process.stdin, output: process.stdout });
    const prompt = () => {
        input.setPrompt(commands.prompt);
        input.prompt();
    };
    input.on("line", async (line) => {
        if (line.trim().toLowerCase() === "exit") return shutDown();
        try {
            const output = await commands.run(line);
            if (output) console.log(output);
        } catch (error) {
            console.error(error);
        }
        prompt();
    });
    input.on("SIGINT", shutDown);
    prompt();
}

async function main(args) {
    if (args.includes("--help")) {
        console.log(HELP);
        return;
    }
    loadEnvFile();
    const masterServer = new MasterServer(createServices(readEnvironment()));
    await masterServer.start();

    const shutDown = async () => {
        console.log("[Master] Shutting down");
        await masterServer.stop();
        process.exit(0);
    };
    process.once("SIGINT", shutDown);
    process.once("SIGTERM", shutDown);
    if (!args.includes("--noconsole")) startConsole(masterServer, shutDown);
}

main(process.argv.slice(2)).catch((error) => {
    console.error(`[Master] Could not start: ${error.message}`);
    process.exit(1);
});
