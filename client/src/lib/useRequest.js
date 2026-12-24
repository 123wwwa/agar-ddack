import { useEffect, useState } from "react";

/**
 * Loads data when the component appears and when `key` changes. Nothing is loaded without a key.
 * Returns { data, error }, which are both null until the request has finished.
 */
export function useRequest(key, load) {
    const [result, setResult] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        if (!key) return undefined;
        let isActive = true;
        load(key).then(
            (data) => isActive && setResult({ key, data, error: null }),
            (error) => isActive && setResult({ key, data: null, error })
        );
        return () => {
            isActive = false;
        };
        // `load` belongs to the key: callers pass a new function in every render
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return result.key === key ? result : { key, data: null, error: null };
}
