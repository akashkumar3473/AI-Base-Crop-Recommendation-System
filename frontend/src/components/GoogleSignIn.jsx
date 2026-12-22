import { useEffect, useId, useRef, useState } from 'react';
import { API_URL } from '../config';

// Google Identity Services is initialized once per document. Only the mounted
// sign-in screen can receive a credential, including after a route change.
let clientPromise;
let receiveCredential;

function loadScript() {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = window.setTimeout(fail, 15000);
        function fail() {
            window.clearTimeout(timer);
            script.remove();
            reject(new Error('Google sign-in unavailable'));
        }
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onerror = fail;
        script.onload = () => {
            window.clearTimeout(timer);
            if (window.google?.accounts?.id) resolve();
            else fail();
        };
        document.head.append(script);
    });
}

async function initializeClient() {
    const response = await fetch(`${API_URL}/api/auth/google/config`, {
        signal: AbortSignal.timeout(90000),
    });
    if (!response.ok) throw new Error('Google sign-in configuration unavailable');
    const { client_id } = await response.json();
    if (!client_id) return null;
    // The user may already have signed in by email while the API woke up.
    if (!receiveCredential) {
        clientPromise = null;
        return null;
    }
    if (!window.google?.accounts?.id) await loadScript();
    const client = window.google.accounts.id;
    client.initialize({
        client_id,
        auto_select: false,
        callback: result => receiveCredential?.(result),
    });
    return client;
}

export default function GoogleSignIn({ language, theme, t, disabled, onCredential }) {
    const button = useRef(null);
    const buttonState = useId();
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState('waiting');
    const hi = language === 'hi';

    useEffect(() => {
        receiveCredential = result => {
            // Ignore a popup opened from a previous sign-in screen.
            if (disabled || result?.state !== buttonState) return;
            const credential = result.credential;
            if (typeof credential === 'string' && credential) onCredential(credential);
            else setStatus('failed');
        };
        return () => { receiveCredential = null; };
    }, [buttonState, onCredential, disabled]);

    useEffect(() => {
        let active = true;
        let observer;
        const container = button.current;
        if (!clientPromise) {
            clientPromise = initializeClient().catch(error => {
                clientPromise = null;
                throw error;
            });
        }
        clientPromise.then(client => {
            if (!active || !client) return;
            setStatus('ready');
            let width = 0;
            observer = new ResizeObserver(() => {
                const nextWidth = Math.min(400, container.clientWidth);
                if (!active || !nextWidth || width === nextWidth) return;
                width = nextWidth;
                container.replaceChildren();
                try {
                    client.renderButton(container, {
                        type: 'standard', size: 'large', text: 'continue_with', width, state: buttonState,
                        theme: theme === 'dark' ? 'filled_black' : 'outline', locale: language,
                    });
                } catch {
                    setStatus('failed');
                }
            });
            observer.observe(container);
        }).catch(() => {
            if (active) setStatus('failed');
        });
        return () => {
            active = false;
            observer?.disconnect();
            container.replaceChildren();
        };
    }, [buttonState, language, theme, attempt]);

    return (
        <div className="auth-google" hidden={status === 'waiting'} inert={disabled}>
            {status === 'failed' && (
                <p role="status">
                    {hi ? 'Google से साइन इन नहीं हो सका। ईमेल का उपयोग करें या ' : 'Google sign-in is unavailable. Use email or '}
                    <button type="button" onClick={() => {
                        setStatus('waiting');
                        setAttempt(n => n + 1);
                    }}>{hi ? 'फिर कोशिश करें' : 'try again'}</button>
                </p>
            )}
            <span hidden={status !== 'ready'}>{t.or}</span>
            <div ref={button} hidden={status !== 'ready'} />
        </div>
    );
}
