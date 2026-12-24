import { useSyncExternalStore } from "react";

/** A value outside of React that components can subscribe to. */
export function createStore(initialValue) {
    let value = initialValue;
    const listeners = new Set();

    const get = () => value;
    const set = (next) => {
        value = next;
        for (const listener of listeners) listener(value);
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    };
    // The server always renders the initial value, and so does the first render in the browser
    const use = () => useSyncExternalStore(subscribe, get, () => initialValue);
    return { get, set, subscribe, use };
}
