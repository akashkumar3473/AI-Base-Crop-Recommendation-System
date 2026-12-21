import { useEffect, useState } from 'react';

export function usePreference(key, options) {
    const [value, setValue] = useState(() => {
        try {
            const saved = localStorage.getItem(key);
            if (options.includes(saved)) return saved;
        } catch { /* Storage is optional. */ }
        return options[0];
    });
    useEffect(() => {
        try { localStorage.setItem(key, value); } catch { /* Keep the in-memory value. */ }
    }, [key, value]);
    return [value, setValue];
}
