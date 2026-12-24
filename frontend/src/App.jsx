import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
const Hero = lazy(() => import('./components/Hero'));
import Landing from './components/Landing';
import { Loading } from './components/Interface';
import { usePreference } from './preferences';
import { useFarmWorkspace } from './useFarmWorkspace';
import { API_URL, WEATHER_API_KEY } from './config';
import translations from './translations';
import { freshnessWindow, needsReview, sensorMetrics } from './components/sensorMetrics';
import { cropHealthValue } from './cropHealthCrops';

const Chatbot = lazy(() => import('./components/Chatbot'));
const LoginPage = lazy(() => import('./components/LoginPage'));
const DashboardPage = lazy(() => import('./components/DashboardPage'));
const NotificationPage = lazy(() => import('./components/NotificationPage'));
const CropRecommendation = lazy(() => import('./components/CropRecommendation'));
const CropHealthCheck = lazy(() => import('./components/CropHealthCheck'));
const WeatherForecast = lazy(() => import('./components/WeatherForecast'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const Cultivation = lazy(() => import('./components/Cultivation'));
const MyFarms = lazy(() => import('./components/MyFarms'));
const ProfilePage = lazy(() => import('./components/ProfilePage'));
const HistoryPage = lazy(() => import('./components/HistoryPage'));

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

const routeNames = ['dashboard','sensors','recommendation','crop-health','notifications','weather','admin','farms','calendar','profile','history'];
const tools = ['soil', 'sowing', 'mandi', 'roi'];

function FarmWorkspace({ user, authToken, admin, setAdmin, language, setLanguage, theme, setTheme, onLogout, onProfile, t, route }) {
    const tool = tools.includes(route) ? route : '';
    const page = tool ? 'recommendation' : routeNames.includes(route) && (route !== 'admin' || user.is_admin) ? route : 'dashboard';
    const [chatOpen, setChatOpen] = useState(false);
    const [chatUsed, setChatUsed] = useState(false);
    const [plannerUsed, setPlannerUsed] = useState(page === 'recommendation');
    const [plannerStart, setPlannerStart] = useState({ key: 0 });
    const [seed, setSeed] = useState(null);
    const [historyFarm, setHistoryFarm] = useState('');
    const farmData = useFarmWorkspace(authToken, onLogout, ['farms','calendar','history','recommendation'].includes(page));
    const [refresh, setRefresh] = useState(0);
    const monitoring = page === 'dashboard' || page === 'sensors';
    const hi = language === 'hi';
    const pageName = {
        dashboard:t.heroTitle, sensors:hi?'सेंसर निगरानी':'Sensor monitoring', recommendation:t.cropRecommendation,
        'crop-health':t.cropHealth, notifications:t.notifications, weather:t.weatherForecast, admin:hi?'एडमिन':'Admin',
        calendar:hi?'फसल कैलेंडर':'Crop calendar',
        farms:hi?'मेरे खेत':'My farms', profile:hi?'मेरी प्रोफ़ाइल':'My profile', history:hi?'पिछली सिफारिशें':'Recommendation history',
    }[page];
    useEffect(() => {
        document.title = pageName + ' | BhoomiSense';
    }, [pageName]);
    useEffect(() => {
        if (page === 'recommendation') setPlannerUsed(true);
        if (page !== 'history') setHistoryFarm('');
        if (page === 'admin') setChatOpen(false);
        if (!tool) {
            window.scrollTo({ top:0, behavior:'instant' });
            document.getElementById('workspace')?.focus({ preventScroll:true });
        }
    }, [page, tool]);
    const [sensorData, setSensorData] = useState(null);
    const [sensorHistory, setSensorHistory] = useState([]);
    const [sensorStatus, setSensorStatus] = useState('loading');
    const [stale, setStale] = useState(false);
    const [sensorPrefill, setSensorPrefill] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [weather, setWeather] = useState(null);
    const [latestPrediction, setLatestPrediction] = useState(null);
    const [cropHealthCrop, setCropHealthCrop] = useState('');
    const city = user.city?.trim() || '';

    // Expire Quick fill even while the planner is open and sensor polling is paused.
    const recordedAt = sensorHistory.at(-1)?.timestamp;
    useEffect(() => {
        const expiry = Date.parse(recordedAt) + freshnessWindow;
        if (!Number.isFinite(expiry) || stale) return;
        const timer = window.setTimeout(() => setStale(true), Math.max(0, expiry - Date.now()));
        return () => window.clearTimeout(timer);
    }, [recordedAt, stale]);

    useEffect(() => {
        if (!monitoring) return;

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
                if (typeof data.latest !== 'object' || data.history.some(row => !row || typeof row !== 'object')) throw new Error();
                const history = data.history.slice(-50);
                const snapshot = JSON.stringify([data.latest, history]);
                setStale(history.length > 0 && needsReview(history.at(-1)));
                if (snapshot !== previousSnapshot) {
                    const clean = row => Object.fromEntries(sensorMetrics.map(({key}) =>
                        [key, Number.isFinite(row[key]) ? row[key] : null]));
                    setSensorData(history.length ? clean(data.latest) : null);
                    setSensorHistory(history.map(row => ({...clean(row),
                        timestamp:typeof row.timestamp === 'string' ? row.timestamp : undefined,
                        time:typeof row.time === 'string' ? row.time : undefined})));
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
    }, [monitoring, refresh]);

    useEffect(() => {
        setWeather(null);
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
        if (nextPage === 'assistant') {
            setChatOpen(true);
            setChatUsed(true);
            return;
        }
        if (nextPage === 'crop-health') setCropHealthCrop('');
        if (nextPage === route) {
            if (tools.includes(nextPage)) document.getElementById('tool-' + nextPage)?.scrollIntoView();
            else window.scrollTo({ top:0, behavior:'instant' });
        } else location.hash = nextPage;
    }

    function openCropHealth(crop) {
        setCropHealthCrop(cropHealthValue(crop));
        location.hash = 'crop-health';
    }

    function startPlan(farm, record) {
        setSensorPrefill(null);
        setLatestPrediction(null);
        setPlannerStart(previous => ({ key: previous.key + 1, farm, record }));
        navigate('recommendation');
    }

    function reuseInputs(record) {
        const farm = farmData.farms.find(item => item.id === record.farm_id && !item.archived);
        startPlan(farm, record);
    }

    function onCultivate(farm, crop, choices = [], area) {
        setSeed({farmId: farm?.id, crop, choices, area});
        navigate('calendar');
    }

    function openHistory(farmId) {
        setHistoryFarm(farmId);
        navigate('history');
    }

    function openSensorRecommendation() {
        const month = new Date().getMonth();
        const season = month >= 5 && month <= 9 ? 'kharif' : (month >= 10 || month <= 1 ? 'rabi' : 'zaid');
        setSensorPrefill({ ...(sensorStatus === 'ready' && !stale ? sensorData : null), season });
        navigate('recommendation');
    }

    function markNotificationsAsRead(id) {
        setNotifications((items) => items.map((item) => (
            id === undefined || id === item.id ? { ...item, read: true } : item
        )));
    }

    const dashboard = <DashboardPage sensorData={sensorData} tankLevel={null} sensorHistory={sensorHistory}
        sensorStatus={sensorStatus} handleAnalyze={openSensorRecommendation} setPage={navigate} t={t} language={language}
        weather={weather} user={user} stale={stale} onRetry={() => {setSensorStatus('loading');setRefresh(n => n + 1);}} monitoringOnly={page === 'sensors'}
        prediction={latestPrediction} />;
    const pages = {
        calendar: <Cultivation hi={hi} {...farmData} seed={seed} clearSeed={() => setSeed(null)} />,
        farms: <MyFarms onCultivate={onCultivate} language={language} user={user} {...farmData}
            onRecommend={farm => startPlan(farm)} onHistory={openHistory} />,
        profile: <ProfilePage language={language} request={farmData.request} onProfile={onProfile} />,
        history: <HistoryPage onCultivate={onCultivate} language={language} {...farmData}
            initialFarmId={historyFarm} onReuse={reuseInputs} onRecommend={() => startPlan()} />,
        admin: user.is_admin && <AdminDashboard authToken={authToken} admin={admin}
            setAdmin={setAdmin} user={user} language={language} onLogout={onLogout} />,
        dashboard, sensors: dashboard,
        notifications: <NotificationPage notifications={notifications} t={t} language={language}
            onMarkAsRead={markNotificationsAsRead} onMarkAllAsRead={() => markNotificationsAsRead()} />,
        'crop-health': <CropHealthCheck language={language} initialCrop={cropHealthCrop} />,
        weather: <WeatherForecast city={city} language={language} />,
    };
    return (
        <div className="farm-app">
            <a className="skip-main" href="#workspace" onClick={e => {e.preventDefault();document.getElementById('workspace')?.focus();}}>{hi?'मुख्य भाग पर जाएँ':'Skip to content'}</a>
            <Hero setPage={navigate} currentPage={tool || page} pageName={pageName} onLogout={onLogout} user={user}
                language={language} setLanguage={setLanguage} theme={theme} setTheme={setTheme} t={t} chatOpen={chatOpen} />
            <main id="workspace" tabIndex="-1" className="workspace-content">
                {page !== 'recommendation' && <div key={page} className="page-enter">
                    <Suspense fallback={<Loading label={t.loading} />}>{pages[page]}</Suspense>
                </div>}
                {(plannerUsed || page === 'recommendation') && <div hidden={page !== 'recommendation'}>
                    <Suspense fallback={<Loading label={t.loading} />}>
                        <CropRecommendation onCultivate={onCultivate} key={plannerStart.key} start={plannerStart} farmData={farmData}
                            setPage={navigate} sensorPrefill={sensorPrefill} language={language}
                            sensorData={sensorStatus === 'ready' && !stale ? sensorData : null} tool={tool} active={page === 'recommendation'}
                            city={city} weather={weather} t={t} onRecommendation={setLatestPrediction} onCropHealth={openCropHealth} />
                    </Suspense>
                </div>}
            </main>
            {page !== 'admin' && chatUsed && (
                <Suspense fallback={<div className="chat-loading" role="status">{t.loading}</div>}>
                    <Chatbot prediction={latestPrediction} language={language} open={chatOpen} setOpen={setChatOpen} />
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
    const [language, setLanguage] = usePreference('bhoomi-language', ['en','hi']);
    const [theme, setTheme] = usePreference('bhoomi-theme', ['light','dark']);
    const [route, setRoute] = useState(() => location.hash.slice(1));
    const preferences = { language, setLanguage, theme, setTheme };
    const t = translations[language];

    useEffect(() => {
        const syncRoute = () => setRoute(location.hash.slice(1));
        window.addEventListener('hashchange', syncRoute);
        return () => window.removeEventListener('hashchange', syncRoute);
    }, []);
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
    }, [theme]);
    const isAuth = !['','home','features','how','faq'].includes(route);
    useEffect(() => {
        if (!session && isAuth) window.scrollTo({ top:0, behavior:'instant' });
    }, [isAuth, session, route]);
    useEffect(() => {
        const privatePage = session || isAuth || isRestoring;
        const name = route === 'register' ? t.createAccount : t.signIn;
        document.querySelector('meta[name="robots"]').content = privatePage ? 'noindex,nofollow' : 'index,follow';
        document.querySelector('meta[name="description"]').content = privatePage
            ? (language === 'hi' ? 'अपना BhoomiSense खाता खोलें।' : 'Access your private BhoomiSense workspace.')
            : (language === 'hi' ? 'मिट्टी, फसल स्वास्थ्य, मंडी भाव और मौसम के साथ खेती की योजना बनाएँ।'
                : 'Choose crops suited to your soil, check crop health and plan your growing season with local weather and mandi prices.');
        if (!session) document.title = isAuth ? name + ' | BhoomiSense'
            : (language === 'hi' ? 'BhoomiSense | खेती की योजना और खेत की जानकारी' : 'BhoomiSense | Crop planning and field insights');
    }, [session, isAuth, isRestoring, route, t, language]);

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
        history.replaceState(null, '', '#dashboard');
        setRoute('dashboard');
        setSession({ user, token });
        handleAdmin(data);
    }

    const currentToken = session?.token;
    const updateProfile = useCallback(({ name, city }) => {
        setSession(current => current?.token === currentToken && current
            ? { ...current, user: { ...current.user, name, city } }
            : current);
    }, [currentToken]);

    const handleLogout = useCallback(() => {
        history.replaceState(null, '', '#signin');
        setRoute('signin');
        try {
            if (readStoredToken() === currentToken) clearStoredSession();
        } catch {
            // Storage may be disabled by the browser.
        }
        setAdmin(null);
        setSession(null);
    }, [currentToken]);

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

    if (isRestoring) return <main><Loading label={t.loading} /></main>;
    if (!session && !isAuth) return <Landing {...preferences} />;
    if (!session) return <Suspense fallback={<Loading label={t.loading} />}>
        <LoginPage key={route} onLogin={handleLogin} t={t} {...preferences} register={route === 'register'} />
    </Suspense>;
    return <Suspense fallback={<Loading label={t.loading} />}><FarmWorkspace route={route} theme={theme} setTheme={setTheme} user={session.user} authToken={session.token} admin={admin} setAdmin={handleAdmin}
        language={language} setLanguage={setLanguage} onProfile={updateProfile} onLogout={handleLogout} t={t} /></Suspense>;
}
