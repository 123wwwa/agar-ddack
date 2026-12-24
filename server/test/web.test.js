"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test, before, after } = require("node:test");
const { exportJWK, generateKeyPair, SignJWT } = require("jose");
const { createLocalJWKSet } = require("jose");
const { createTokenVerifier } = require("../src/auth");
const { createApp } = require("../src/web/app");
const { createServices } = require("./helpers");

const WEBP = Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"), Buffer.alloc(20)]);

let directory;
let server;
let base;
const suggestions = [];

before(async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "agarddack-"));
    const services = createServices({
        corsOrigins: ["http://localhost:3000"],
        skinsDir: path.join(directory, "skins"),
        pendingSkinsDir: path.join(directory, "pending"),
    });
    services.database.saveSuggestion = async (suggestion) => suggestions.push(suggestion);
    server = http.createServer(createApp({ listServers: () => [{ id: 1, port: 4500 }] }, services));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true });
});

function upload({ token = "valid-user1", name = "abc", file = WEBP, isPublic = false } = {}) {
    const form = new FormData();
    form.append("name", name);
    form.append("isPublic", String(isPublic));
    form.append("file", new Blob([file]), "../../evil.webp");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    return fetch(`${base}/api/skins`, { method: "POST", body: form, headers });
}

test("the list of servers is public", async () => {
    const response = await fetch(`${base}/api/servers`, { headers: { Origin: "http://localhost:3000" } });
    assert.deepEqual(await response.json(), [{ id: 1, port: 4500 }]);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:3000");
});

test("other origins do not get access", async () => {
    const response = await fetch(`${base}/api/servers`, { headers: { Origin: "http://evil.example" } });
    assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("an account only shows statistics", async () => {
    const response = await fetch(`${base}/api/accounts/somebody`);
    assert.deepEqual(Object.keys(await response.json()).sort(), [
        "bestExp",
        "gameplays",
        "kills",
        "level",
        "totalExp",
    ]);
});

test("personal skins are stored below the own account", async () => {
    assert.equal((await upload()).status, 201);
    assert.deepEqual(await (await fetch(`${base}/api/skins/user1`)).json(), ["abc"]);
    assert.deepEqual(await (await fetch(`${base}/api/skins`)).json(), []);
    const skin = await fetch(`${base}/skins/user1/abc.webp`);
    assert.equal(skin.headers.get("content-type"), "image/webp");
    assert.equal(skin.headers.get("access-control-allow-origin"), "*");
});

test("skins for everybody wait for an admin", async () => {
    assert.equal((await upload({ name: "all", isPublic: true })).status, 201);
    assert.deepEqual(await (await fetch(`${base}/api/skins`)).json(), []);
    assert.deepEqual(fs.readdirSync(path.join(directory, "pending")), ["all-user1.webp"]);
});

test("invalid uploads are rejected", async () => {
    assert.equal((await upload({ token: null })).status, 401);
    assert.equal((await upload({ token: "forged" })).status, 401);
    assert.equal((await upload({ token: "valid-../../x" })).status, 400);
    assert.equal((await upload({ name: "../a" })).status, 400);
    assert.equal((await upload({ name: "toolong" })).status, 400);
    assert.equal((await upload({ file: Buffer.from("<script>") })).status, 400);
    assert.equal((await upload({ file: Buffer.concat([WEBP, Buffer.alloc(600 * 1024)]) })).status, 400);
    assert.deepEqual(fs.readdirSync(path.join(directory, "skins", "user1")), ["abc.webp"]);
});

test("the list of skins cannot leave its directory", async () => {
    assert.deepEqual(await (await fetch(`${base}/api/skins/..%2F..`)).json(), []);
    assert.equal((await fetch(`${base}/skins/..%2f..%2fetc%2fpasswd`)).status >= 400, true);
});

test("suggestions are cleaned, and the uid of the client is not trusted", async () => {
    const send = (body) =>
        fetch(`${base}/api/suggestions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
    assert.equal((await send({ content: "x".repeat(1000), name: "a", uid: "somebody-else" })).status, 204);
    assert.equal(suggestions[0].content.length, 300);
    assert.equal(suggestions[0].uid, "");
    assert.equal((await send({ content: "   " })).status, 400);
    assert.equal((await send(null)).status, 400);
});

test("reports need a player and a message", async () => {
    const send = (body) =>
        fetch(`${base}/api/reports`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
    assert.equal((await send({ publicId: 5, name: "a", message: "b" })).status, 204);
    assert.equal((await send({ publicId: -1, message: "b" })).status, 400);
    assert.equal((await send({ publicId: 5 })).status, 400);
});

test("only tokens of the own Firebase project are accepted", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "key", alg: "RS256" }] });
    const verify = createTokenVerifier("my-project", keys);
    const sign = (project, expires, key = privateKey) =>
        new SignJWT({})
            .setProtectedHeader({ alg: "RS256", kid: "key" })
            .setSubject("user1")
            .setIssuer(`https://securetoken.google.com/${project}`)
            .setAudience(project)
            .setExpirationTime(expires)
            .sign(key);

    assert.equal(await verify(await sign("my-project", "1h")), "user1");
    assert.equal(await verify(await sign("other-project", "1h")), "");
    assert.equal(await verify(await sign("my-project", Math.floor(Date.now() / 1000) - 3600)), "");
    const other = await generateKeyPair("RS256");
    assert.equal(await verify(await sign("my-project", "1h", other.privateKey)), "");
    assert.equal(await verify("not a token"), "");
    assert.equal(await verify(undefined), "");
    assert.equal(await createTokenVerifier("")("anything"), "");
});
