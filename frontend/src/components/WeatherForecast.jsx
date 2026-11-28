import { useEffect, useRef, useState } from 'react';
import { getWeatherForecast } from '../weatherForecast';

const formatDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

function WeatherForecast({ city: profileCity = '', compact = false }) {
    const [city, setCity] = useState(profileCity);
    const [locations, setLocations] = useState([]);
    const [locationId, setLocationId] = useState('');
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
    const Heading = compact ? 'h2' : 'h1';
    const selectedLocation = locations.find((item) => item.id === locationId);

    useEffect(() => () => request.current?.abort(), []);

    const changeCity = (event) => {
        setCity(event.target.value);
        setLocations([]);
        setLocationId('');
        setForecast(null);
        setError('');
    };

    const fetchForecast = async (event) => {
        event.preventDefault();
        const location = city.trim();
        if (request.current || (locations.length > 0 && !selectedLocation)) return;
        if (!location) {
            setError('Enter a city name to get a forecast.');
            return;
        }

        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setError('');
        setForecast(null);
        try {
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
            const result = await getWeatherForecast(location, signal, selectedLocation);
            if (controller.signal.aborted) return;
            if (result.locations) setLocations(result.locations);
            else setForecast(result);
        } catch (requestError) {
            if (!controller.signal.aborted) {
                const fallback = 'Could not load the forecast. Try again in a moment.';
                setError(requestError instanceof Error && !(requestError instanceof TypeError) && requestError.name !== 'TimeoutError'
                    ? requestError.message
                    : fallback);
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
                        <input id="forecast-city" placeholder="Enter a city" value={city} onChange={changeCity}
                            required disabled={loading}
                            className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20" />
                        <button type="submit" disabled={loading || (locations.length > 0 && !selectedLocation)}
                            className="shrink-0 rounded-xl bg-[#174b35] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                            {loading ? 'Getting forecast…' : 'Get forecast'}
                        </button>
                    </div>
                    {locations.length > 0 && (
                        <div className="mt-3">
                            <label htmlFor="forecast-location-choice" className="text-sm font-medium text-slate-700">Choose location</label>
                            <select id="forecast-location-choice" value={locationId} required disabled={loading}
                                onChange={(event) => {
                                    setLocationId(event.target.value);
                                    setForecast(null);
                                    setError('');
                                }}
                                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20">
                                <option value="">Select a matching location</option>
                                {locations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                            </select>
                        </div>
                    )}
                    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
                </form>
            </div>

            {forecast && (
                <section aria-labelledby="forecast-location">
                    <h2 id="forecast-location" className="text-lg font-semibold text-slate-900">{forecast.name}</h2>
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {forecast.days.map((item) => (
                            <li key={item.local.toISOString()} className="rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                                <p className="font-semibold text-slate-900">{formatDay.format(item.local)}</p>
                                <p className="text-xs text-slate-600">{formatTime.format(item.local)} local</p>
                                <div className="mt-2 flex items-center">
                                    <p className="text-2xl font-semibold tabular-nums text-emerald-900">{Math.round(item.temperature)}°C</p>
                                    {item.icon && (
                                        <img alt="" src={`https://openweathermap.org/img/wn/${item.icon}.png`}
                                            width="50" height="50" loading="lazy" decoding="async" />
                                    )}
                                </div>
                                {item.description && <p className="capitalize text-slate-700">{item.description}</p>}
                                <p className="mt-2 text-slate-600">Humidity {item.humidity == null ? '—' : `${item.humidity}%`}</p>
                                <p className="text-slate-600">Wind {item.wind == null ? '—' : `${item.wind} m/s`}</p>
                            </li>
                        ))}
                    </ul>
                    {forecast.source === 'Open-Meteo' && (
                        <p className="mt-3 text-sm text-slate-600">
                            Weather data provided by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}

export default WeatherForecast;
