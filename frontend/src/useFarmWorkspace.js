import { useCallback, useEffect, useState } from 'react';
import { API_URL } from './config';

// Keep private data in the signed-in workspace. A logout unmounts this hook.
export function useFarmWorkspace(token, onLogout, needsFarms) {
    const [farms, setFarms] = useState([]);
    const [status, setStatus] = useState('loading');
    const [version, setVersion] = useState(0);

    const request = useCallback(async (path, { method = 'GET', body, signal } = {}) => {
        const timeout = AbortSignal.timeout(25000);
        const response = await fetch(API_URL + path, {
            method,
            headers: {
                Authorization: 'Bearer ' + token,
                ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            cache: 'no-store',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        if (response.status === 401 && !signal?.aborted) onLogout();
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || typeof data !== 'object') {
            const error = new Error(data?.error || 'Could not complete your request. Try again.');
            error.status = response.status;
            throw error;
        }
        return data;
    }, [token, onLogout]);

    const refreshFarms = useCallback((background=false) => {
        if (background !== true) setStatus('loading');
        setVersion(n => n + 1);
    }, []);
    useEffect(() => {
        if (!needsFarms) return;
        const controller = new AbortController();
        request('/api/farms', { signal: controller.signal }).then(data => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(data.farms)) throw new Error('Invalid farm list');
            setFarms(data.farms);
            setStatus('ready');
        }).catch(() => {
            if (!controller.signal.aborted) setStatus('error');
        });
        return () => controller.abort();
    }, [request, version, needsFarms]);

    return { request, farms, loading: status === 'loading', error: status === 'error', onRefresh: refreshFarms };
}
