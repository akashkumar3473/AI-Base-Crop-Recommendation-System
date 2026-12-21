import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import Hero from './components/Hero';
import LoginPage from './components/LoginPage';
import { API_URL, WEATHER_API_KEY } from './config';
import translations from './translations';
import { cropHealthValue } from './cropHealthCrops';

const Chatbot = lazy(() => import('./components/Chatbot'));
const DashboardPage = lazy(() => import('./components/DashboardPage'));
const NotificationPage = lazy(() => import('./components/NotificationPage'));
const CropRecommendation = lazy(() => import('./components/CropRecommendation'));
const CropHealthCheck = lazy(() => import('./components/CropHealthCheck'));
const WeatherForecast = lazy(() => import('./components/WeatherForecast'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));

function readStoredToken() {
    try {
        return localStorage.getItem('authToken');
    } catch {
        return null;
    }
}

function clearStoredSession() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
}

function verifySession(token, signal) {
    return fetch(`${API_URL}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    });
}

function FarmWorkspace({ user, authToken, admin, setAdmin, language, setLanguage, onLogout, t }) {
    const [page, setPage] = useState('dashboard');
    const [sensorData, setSensorData] = useState(null);
    const [sensorHistory, setSensorHistory] = useState([]);
    const [sensorStatus, setSensorStatus] = useState('loading');
    const [sensorPrefill, setSensorPrefill] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [weather, setWeather] = useState(null);
    const [latestPrediction, setLatestPrediction] = useState(null);
    const [cropHealthCrop, setCropHealthCrop] = useState('');
    const city = user.city?.trim() || '';

    useEffect(() => {
        if (page !== 'dashboard') return;

        const controller = new AbortController();
        let pending = false;
        let previousSnapshot;

        async function refreshSensors() {
            if (pending || document.hidden) return;
            pending = true;
            try {
                const response = await fetch(`${API_URL}/api/dashboard-data`, {
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
                    cache: 'no-store',
                });
                if (!response.ok) throw new Error('Sensor data unavailable');
                const data = await response.json();
                if (!Array.isArray(data.history) || !data.latest) throw new Error('Invalid sensor response');
                if (controller.signal.aborted) return;
                const latestTimestamp = data.history.at(-1)?.timestamp;
                const snapshot = data.history.length === 0
                    ? 'empty'
                    : latestTimestamp && `${latestTimestamp}:${data.history.length}`;
                if (!snapshot || snapshot !== previousSnapshot) {
                    setSensorData(data.history.length ? data.latest : null);
                    setSensorHistory(data.history);
                    previousSnapshot = snapshot;
                }
                setSensorStatus(data.history.length ? 'ready' : 'empty');
            } catch {
                if (!controller.signal.aborted) setSensorStatus('unavailable');
            } finally {
                pending = false;
            }
        }

        refreshSensors();
        const interval = window.setInterval(refreshSensors, 5000);
        document.addEventListener('visibilitychange', refreshSensors);
        return () => {
            controller.abort();
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', refreshSensors);
        };
    }, [page]);

    useEffect(() => {
        if (!city || !WEATHER_API_KEY) return;

        const controller = new AbortController();
        const params = new URLSearchParams({ q: city, appid: WEATHER_API_KEY, units: 'metric' });

        async function fetchWeather() {
            try {
                const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?${params}`, {
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
                });
                if (!response.ok) throw new Error('Weather unavailable');
                const data = await response.json();
                if (!controller.signal.aborted) setWeather(data);
            } catch {
                if (!controller.signal.aborted) setWeather(null);
            }
        }

        fetchWeather();
        return () => controller.abort();
    }, [city]);

    function navigate(nextPage) {
        if (nextPage === page) return;
        setSensorPrefill(null);
        if (nextPage === 'crop-health') setCropHealthCrop('');
        setPage(nextPage);
    }

    function openCropHealth(crop) {
        setCropHealthCrop(cropHealthValue(crop));
        setPage('crop-health');
    }

    function openSensorRecommendation() {
        const month = new Date().getMonth();
        const season = month >= 5 && month <= 9 ? 'kharif' : (month >= 10 || month <= 1 ? 'rabi' : 'zaid');
        setSensorPrefill({ ...(sensorStatus === 'ready' ? sensorData : null), season });
        setPage('recommendation');
    }

    function markNotificationsAsRead(id) {
        setNotifications((items) => items.map((item) => (
            id === undefined || id === item.id ? { ...item, read: true } : item
        )));
    }

    const pages = {
        admin: user.is_admin && <AdminDashboard authToken={authToken} admin={admin}
            setAdmin={setAdmin} user={user} language={language} onLogout={onLogout} />,
        dashboard: <DashboardPage sensorData={sensorData} tankLevel={null} sensorHistory={sensorHistory}
            sensorStatus={sensorStatus} handleAnalyze={openSensorRecommendation} setPage={navigate} t={t} />,
        notifications: <NotificationPage notifications={notifications} t={t}
            onMarkAsRead={markNotificationsAsRead} onMarkAllAsRead={() => markNotificationsAsRead()} />,
        recommendation: <CropRecommendation setPage={navigate} sensorPrefill={sensorPrefill}
            city={city} weather={weather} t={t} onRecommendation={setLatestPrediction} onCropHealth={openCropHealth} />,
        'crop-health': <CropHealthCheck initialCrop={cropHealthCrop} />,
        weather: <WeatherForecast city={city} />,
    };

    return (
        <div className="farm-app">
            <Hero setPage={navigate} currentPage={page} onLogout={onLogout} userName={user.name} isAdmin={user.is_admin}
                language={language} setLanguage={setLanguage} weather={weather} t={t} />
            <main className="workspace-content">
                <Suspense fallback={<p className="page-status" role="status">{t.loading}</p>}>
                    {pages[page]}
                </Suspense>
            </main>
            {page !== 'admin' && (
                <Suspense fallback={null}>
                    <Chatbot prediction={latestPrediction} />
                </Suspense>
            )}
        </div>
    );
}

export default function App() {
    const [storedToken] = useState(readStoredToken);
    const [isRestoring, setIsRestoring] = useState(Boolean(storedToken));
    const [session, setSession] = useState(null);
    const [admin, setAdmin] = useState(null);
    const [language, setLanguage] = useState('en');
    const t = translations[language];

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    useEffect(() => {
        if (!storedToken) return;

        const controller = new AbortController();

        async function restoreSession() {
            try {
                const response = await verifySession(storedToken, controller.signal);
                if (controller.signal.aborted) return;
                if (!response.ok) {
                    if ([400, 401, 403].includes(response.status) && readStoredToken() === storedToken) clearStoredSession();
                    return;
                }
                const data = await response.json();
                if (!controller.signal.aborted && data.valid && data.user) {
                    setSession({ user: data.user, token: storedToken });
                }
            } catch {
                // A temporary verification failure leaves the user at sign-in.
            } finally {
                if (!controller.signal.aborted) setIsRestoring(false);
            }
        }

        restoreSession();
        return () => controller.abort();
    }, [storedToken]);

    // Admin access lives in this tab only. Never put it in browser storage.
    useEffect(() => {
        if (!admin) return;
        const lock = () => setAdmin(null);
        const checkExpiry = () => {
            if (Date.now() >= admin.expiresAt) lock();
        };
        const timer = window.setTimeout(lock, Math.max(0, admin.expiresAt - Date.now()));
        document.addEventListener('visibilitychange', checkExpiry);
        window.addEventListener('pagehide', lock);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', checkExpiry);
            window.removeEventListener('pagehide', lock);
        };
    }, [admin]);

    const handleAdmin = useCallback((data) => {
        setAdmin(data?.admin_token && Number.isFinite(data.admin_expires_at)
            ? { token: data.admin_token, expiresAt: data.admin_expires_at * 1000 }
            : null);
    }, []);

    function handleLogin(data) {
        const { user, token } = data;
        try {
            localStorage.setItem('authToken', token);
        } catch {
            // Sign-in still works when the browser blocks persistent storage.
        }
        setSession({ user, token });
        handleAdmin(data);
    }

    const handleLogout = useCallback(() => {
        try {
            if (readStoredToken() === session?.token) clearStoredSession();
        } catch {
            // Storage may be disabled by the browser.
        }
        setAdmin(null);
        setSession(null);
    }, [session]);

    // A block or deletion invalidates the server session even in a long-lived tab.
    useEffect(() => {
        if (!session) return;
        const controller = new AbortController();
        let checking = false;
        async function recheck() {
            if (document.hidden || checking) return;
            checking = true;
            try {
                const response = await verifySession(session.token, controller.signal);
                if (!controller.signal.aborted && [401, 403].includes(response.status)) handleLogout();
            } catch {
                // Retry on the next check if the network is down.
            } finally {
                checking = false;
            }
        }
        const interval = window.setInterval(recheck, 60000);
        document.addEventListener('visibilitychange', recheck);
        window.addEventListener('online', recheck);
        return () => {
            controller.abort();
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', recheck);
            window.removeEventListener('online', recheck);
        };
    }, [session, handleLogout]);

    useEffect(() => {
        function onStorage(event) {
            if (event.key === null || (event.key === 'authToken' && event.newValue !== session?.token)) {
                setAdmin(null);
                setSession(null);
            }
        }
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [session]);

    if (isRestoring) return <main className="page-status" role="status">{t.loading}</main>;
    if (!session) return <LoginPage onLogin={handleLogin} t={t} language={language} setLanguage={setLanguage} />;
    return <FarmWorkspace user={session.user} authToken={session.token} admin={admin} setAdmin={handleAdmin}
        language={language} setLanguage={setLanguage} onLogout={handleLogout} t={t} />;
}
