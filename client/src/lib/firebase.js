import { FIREBASE_CONFIG } from "@/lib/config";

let services = null;

/** Loads Firebase when it is needed for the first time. It is much bigger than the game itself. */
export function loadFirebase() {
    services ||= (async () => {
        const [{ initializeApp }, auth, firestore] = await Promise.all([
            import("firebase/app"),
            import("firebase/auth"),
            import("firebase/firestore/lite"),
        ]);
        const app = initializeApp(FIREBASE_CONFIG);
        return { auth, firestore, currentAuth: auth.getAuth(app), database: firestore.getFirestore(app) };
    })();
    return services;
}
