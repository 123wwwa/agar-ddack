import { API_URL } from "@/lib/config";

async function request(path, { token, json, body, method = "GET" } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (json) headers["Content-Type"] = "application/json";

    const response = await fetch(`${API_URL}/api${path}`, {
        method,
        headers,
        body: json ? JSON.stringify(json) : body,
    });
    if (!response.ok) {
        const { error } = await response.json().catch(() => ({}));
        throw Object.assign(new Error(error || `HTTP ${response.status}`), { status: response.status });
    }
    return response.status === 204 ? null : response.json();
}

export const getAccount = (uid) => request(`/accounts/${encodeURIComponent(uid)}`);
export const getGames = (uid) => request(`/accounts/${encodeURIComponent(uid)}/games`);
export const getScoreboard = () => request("/scoreboard");
export const getDailyScoreboard = () => request("/scoreboard/today");
export const getSkins = (uid) => request(uid ? `/skins/${encodeURIComponent(uid)}` : "/skins");
export const sendReport = (report) => request("/reports", { method: "POST", json: report });
export const sendSuggestion = (suggestion, token) =>
    request("/suggestions", { method: "POST", json: suggestion, token });

export function uploadSkin({ name, isPublic, file }, token) {
    const form = new FormData();
    // The server reads the fields in this order, so the file has to be the last one
    form.append("name", name);
    form.append("isPublic", String(isPublic));
    form.append("file", file, `${name}.webp`);
    return request("/skins", { method: "POST", body: form, token });
}

/** WebSocket URL of the first game server that has a free place. */
export async function findGameServer() {
    const servers = await request("/servers");
    const server = servers.find(({ players, maxPlayers }) => players < maxPlayers) || servers[0];
    if (!server) throw new Error("There is no game server");
    if (server.url) return server.url;

    const { protocol, hostname } = new URL(API_URL);
    return `${protocol === "https:" ? "wss" : "ws"}://${hostname}:${server.port}`;
}
