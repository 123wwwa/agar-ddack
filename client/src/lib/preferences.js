import { createStore } from "@/lib/store";

const STORAGE_KEY = "agarddack.preferences";
const MAX_BLOCKED_PLAYERS = 200;

export const DEFAULT_SETTINGS = {
    showSkin: true,
    showName: true,
    showColor: true,
    showMass: true,
    showDarkTheme: true,
    showExpbar: true,
    showChat: true,
    showLeaderBoard: true,
    smooth: true,
    cellTrans: true,
    ignoreSmall: false,
    mouseLine: false,
    mouseFeed: false,
    showBackground: false,
    volume: 0.1,
    animationDuration: 120, // milliseconds
};

/** Values of `KeyboardEvent.code`, which do not depend on the language of the keyboard. */
export const DEFAULT_SHORTCUTS = {
    split: "Space",
    feed: "KeyW",
    autofeed: "KeyE",
    split4: "KeyR",
    split8: "KeyT",
    split16: "KeyY",
    freeze: "KeyS",
    spectate: "KeyQ",
};

const DEFAULTS = {
    nickname: "",
    skin: "",
    settings: DEFAULT_SETTINGS,
    shortcuts: DEFAULT_SHORTCUTS,
    blockedPlayers: [], // [{ publicId, name }]
    hideChat: false,
    hidePings: false,
};

const store = createStore(DEFAULTS);

/** Takes over only what has the same type as the default, because stored data can be old or broken. */
function merge(defaults, data) {
    const merged = { ...defaults };
    for (const key of Object.keys(defaults)) {
        if (data && typeof data[key] === typeof defaults[key]) merged[key] = data[key];
    }
    return merged;
}

function sanitize(data) {
    const preferences = merge(DEFAULTS, data);
    preferences.settings = merge(DEFAULT_SETTINGS, data?.settings);
    preferences.shortcuts = merge(DEFAULT_SHORTCUTS, data?.shortcuts);
    preferences.blockedPlayers = Array.isArray(data?.blockedPlayers)
        ? data.blockedPlayers
              .filter((player) => Number.isInteger(player?.publicId))
              .slice(-MAX_BLOCKED_PLAYERS)
        : [];
    return preferences;
}

export const getPreferences = store.get;
export const subscribeToPreferences = store.subscribe;
export const usePreferences = store.use;

/** Has to be called once in the browser. */
export function loadPreferences() {
    try {
        store.set(sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY))));
    } catch {
        // The browser does not allow to store data, or the data is broken
    }
}

export function updatePreferences(changes) {
    store.set(sanitize({ ...store.get(), ...changes }));
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store.get()));
    } catch {
        // The preferences last until the page is closed
    }
}

export const updateSetting = (name, value) =>
    updatePreferences({ settings: { ...store.get().settings, [name]: value } });

/** Two commands cannot share a key, so the command that had `code` gets the old key of `name`. */
export function updateShortcut(name, code) {
    const { shortcuts } = store.get();
    const other = Object.keys(shortcuts).find((key) => shortcuts[key] === code);
    const swapped = other ? { [other]: shortcuts[name] } : {};
    updatePreferences({ shortcuts: { ...shortcuts, ...swapped, [name]: code } });
}

export const isBlocked = (publicId) =>
    store.get().blockedPlayers.some((player) => player.publicId === publicId);

export const unblockPlayer = (publicId) =>
    updatePreferences({
        blockedPlayers: store.get().blockedPlayers.filter((player) => player.publicId !== publicId),
    });

export function blockPlayer({ publicId, name }) {
    if (!isBlocked(publicId)) {
        updatePreferences({ blockedPlayers: [...store.get().blockedPlayers, { publicId, name }] });
    }
}
