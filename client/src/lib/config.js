// Next.js replaces these expressions at build time, so they have to be written out in full

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");
export const SKIN_URL = `${API_URL}/skins`;
export const DISCORD_URL = process.env.NEXT_PUBLIC_DISCORD_URL || "";
export const YOUTUBE_ID = process.env.NEXT_PUBLIC_YOUTUBE_ID || "";

export const FIREBASE_CONFIG = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Without Firebase, everybody plays as a guest. */
export const HAS_ACCOUNTS = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
