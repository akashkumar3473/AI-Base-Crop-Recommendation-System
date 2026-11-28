import { useEffect, useRef, useState } from 'react';
import { WEATHER_API_KEY } from '../config';

const formatDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

function selectDailyForecast(data) {
    const daily = new Map();
    const offset = Number.isFinite(data.city?.timezone) ? data.city.timezone : 0;
    for (const item of data.list || []) {
        if (!Number.isFinite(item.dt) || !Number.isFinite(item.main?.temp)) continue;
        const local = new Date((item.dt + offset) * 1000);
        const date = local.toISOString().slice(0, 10);
        const distanceFromNoon = Math.abs(local.getUTCHours() * 60 + local.getUTCMinutes() - 720);
        if (!daily.has(date) || distanceFromNoon < daily.get(date).distanceFromNoon) {
            daily.set(date, { ...item, local, distanceFromNoon });
        }
    }
    return [...daily.values()].sort((a, b) => a.dt - b.dt).slice(0, 5);
}

function WeatherForecast({ city: profileCity = '', compact = false }) {
    const [city, setCity] = useState(profileCity);
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
    const Heading = compact ? 'h2' : 'h1';

    useEffect(() => () => request.current?.abort(), []);

    const fetchForecast = async (event) => {
        event.preventDefault();
        const location = city.trim();
        if (!location || request.current) return;

        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setError('');
        setForecast(null);
        try {
            const params = new URLSearchParams({ q: location, appid: WEATHER_API_KEY, units: 'metric' });
            const response = await fetch(`https://api.openweathermap.org/data/2.5/forecast?${params}`, {
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
            });
            if (!response.ok) {
                throw new Error(response.status === 404 ? 'City not found. Check the city name and try again.' : 'The forecast is temporarily unavailable.');
            }

            const data = await response.json();
            const days = selectDailyForecast(data);
            if (days.length === 0) throw new Error('No forecast readings are available for this city.');
            const name = [data.city?.name || location, data.city?.country].filter(Boolean).join(', ');
            setForecast({ name, days });
        } catch (requestError) {
            if (!controller.signal.aborted) {
                setError(requestError instanceof TypeError || requestError.name === 'TimeoutError'
                    ? 'The forecast is temporarily unavailable.'
                    : requestError.message);
            }
        } finally {
            if (!controller.signal.aborted) setLoading(false);
            request.current = null;
        }
    };

    return (
        <div className="space-y-5">
            <header>
                <Heading className={`font-semibold tracking-tight text-slate-900 ${compact ? 'text-2xl' : 'text-3xl sm:text-4xl'}`}>Weather forecast</Heading>
                <p className="mt-2 text-sm text-slate-600">Check temperature, humidity and wind for the next five days.</p>
            </header>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
                <form onSubmit={fetchForecast} className="max-w-xl">
                    <label htmlFor="forecast-city" className="text-sm font-medium text-slate-700">City</label>
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                        <input id="forecast-city" placeholder="Enter a city" value={city} onChange={(event) => setCity(event.target.value)}
                            required disabled={loading || !WEATHER_API_KEY}
                            className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20" />
                        <button type="submit" disabled={loading || !WEATHER_API_KEY}
                            className="shrink-0 rounded-xl bg-[#174b35] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                            {loading ? 'Getting forecast…' : 'Get forecast'}
                        </button>
                    </div>
                    {!WEATHER_API_KEY && <p role="status" className="mt-3 text-sm text-slate-600">Weather forecasts are unavailable until the service is configured.</p>}
                    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
                </form>
            </div>

            {forecast && (
                <section aria-labelledby="forecast-location">
                    <h2 id="forecast-location" className="text-lg font-semibold text-slate-900">{forecast.name}</h2>
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {forecast.days.map((item) => (
                            <li key={item.dt} className="rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                                <p className="font-semibold text-slate-900">{formatDay.format(item.local)}</p>
                                <p className="text-xs text-slate-600">{formatTime.format(item.local)} local</p>
                                <div className="mt-2 flex items-center">
                                    <p className="text-2xl font-semibold tabular-nums text-emerald-900">{Math.round(item.main.temp)}°C</p>
                                    {item.weather?.[0]?.icon && (
                                        <img alt="" src={`https://openweathermap.org/img/wn/${item.weather[0].icon}.png`}
                                            width="50" height="50" loading="lazy" decoding="async" />
                                    )}
                                </div>
                                <p className="capitalize text-slate-700">{item.weather?.[0]?.description}</p>
                                <p className="mt-2 text-slate-600">Humidity {item.main.humidity}%</p>
                                <p className="text-slate-600">Wind {item.wind?.speed ?? '—'} m/s</p>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

export default WeatherForecast;
