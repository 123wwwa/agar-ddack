import { HAS_ACCOUNTS } from "@/lib/config";
import { loadFirebase } from "@/lib/firebase";
import { getPreferences, subscribeToPreferences, updatePreferences } from "@/lib/preferences";
import { createStore } from "@/lib/store";

const SAVE_DELAY = 2000;

/** The preferences that follow an account to other devices. */
const SYNCED = ["settings", "shortcuts", "blockedPlayers"];

/** `user` is { uid, photo }, or null for guests. */
const store = createStore({ isLoading: HAS_ACCOUNTS, user: null });

export const useAccount = store.use;

/** Has to be called once in the browser. */
export async function watchAccount() {
    if (!HAS_ACCOUNTS) return;
    try {
        const { auth, currentAuth } = await loadFirebase();
        auth.onAuthStateChanged(currentAuth, (user) => {
            store.set({ isLoading: false, user: user && { uid: user.uid, photo: user.photoURL } });
            syncPreferences(user?.uid).catch((error) => console.warn("Could not sync the settings:", error));
        });
    } catch (error) {
        console.error("Could not load the accounts:", error);
        store.set({ isLoading: false, user: null });
    }
}

export async function signIn() {
    const { auth, currentAuth } = await loadFirebase();
    try {
        await auth.signInWithPopup(currentAuth, new auth.GoogleAuthProvider());
    } catch (error) {
        const wasCancelled = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(
            error.code
        );
        if (!wasCancelled) throw error;
    }
}

export async function signOut() {
    const { auth, currentAuth } = await loadFirebase();
    await auth.signOut(currentAuth);
}

/** Proves to the server who the user is. "" for guests. */
export async function getToken() {
    if (!store.get().user) return "";
    const { currentAuth } = await loadFirebase();
    return (await currentAuth.currentUser?.getIdToken()) || "";
}

/* ---------- Public profile ---------- */

export const EMPTY_PROFILE = { name: "", introduction: "", nameChanges: 0 };
export const MAX_NAME_CHANGES = 2;

export async function getProfile(uid) {
    if (!HAS_ACCOUNTS) return EMPTY_PROFILE;
    const { firestore, database } = await loadFirebase();
    const profile = await firestore.getDoc(firestore.doc(database, "users", uid));
    return { ...EMPTY_PROFILE, ...profile.data() };
}

/** Counts the changes of the name, like firestore.rules demand it. */
export async function saveProfile(uid, { name, introduction }) {
    const { firestore, database } = await loadFirebase();
    const current = await getProfile(uid);
    const isNewName = name !== current.name || current.nameChanges === 0;
    await firestore.setDoc(firestore.doc(database, "users", uid), {
        name,
        introduction,
        nameChanges: current.nameChanges + (isNewName ? 1 : 0),
    });
}

/* ---------- Preferences ---------- */

let stopSync = () => {};

async function syncPreferences(uid) {
    stopSync();
    if (!uid) return;

    let isActive = true;
    let timer = null;
    let unsubscribe = () => {};
    stopSync = () => {
        isActive = false;
        clearTimeout(timer);
        unsubscribe();
    };

    const { firestore, database } = await loadFirebase();
    const reference = firestore.doc(database, "users", uid, "private", "preferences");
    const select = (preferences) => Object.fromEntries(SYNCED.map((key) => [key, preferences[key]]));
    const stored = await firestore.getDoc(reference);
    if (!isActive) return;
    if (stored.exists()) updatePreferences(select(stored.data()));

    let saved = JSON.stringify(select(getPreferences()));
    const save = async () => {
        const data = select(getPreferences());
        saved = JSON.stringify(data);
        await firestore.setDoc(reference, data);
    };
    unsubscribe = subscribeToPreferences((preferences) => {
        clearTimeout(timer);
        if (JSON.stringify(select(preferences)) === saved) return;
        timer = setTimeout(
            () => save().catch((error) => console.warn("Could not save the settings:", error)),
            SAVE_DELAY
        );
    });
}
