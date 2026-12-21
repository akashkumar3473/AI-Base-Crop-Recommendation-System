import { useEffect, useRef, useState } from 'react';
import { LuCloud, LuCloudFog, LuCloudLightning, LuCloudRain, LuCloudSnow, LuCloudSun, LuDroplets, LuMapPin, LuSearch, LuSun, LuWind } from 'react-icons/lu';
import { PageHeading } from './Interface';
import './FieldTools.css';
import { getWeatherForecast } from '../weatherForecast';

const descriptions = {
    Clear: 'साफ़', 'Mostly clear': 'मुख्यतः साफ़', 'Partly cloudy': 'आंशिक बादल', Overcast: 'घने बादल',
    Fog: 'कोहरा', 'Freezing fog': 'जमने वाला कोहरा', Drizzle: 'बूंदाबांदी', 'Freezing drizzle': 'जमने वाली बूंदाबांदी',
    Rain: 'बारिश', 'Heavy rain': 'भारी बारिश', 'Freezing rain': 'जमने वाली बारिश', Snow: 'बर्फ़बारी',
    'Heavy snow': 'भारी बर्फ़बारी', 'Snow grains': 'बर्फ़ के कण', Showers: 'बौछारें', 'Heavy showers': 'तेज़ बौछारें',
    'Snow showers': 'बर्फ़ की बौछारें', Thunderstorms: 'गरज के साथ बारिश', 'Heavy thunderstorms': 'तेज़ गरज के साथ बारिश',
    'Thunderstorms with hail': 'गरज के साथ ओले',
};

function ForecastIcon({ item }) {
    if (item.icon) return <img alt="" src={`https://openweathermap.org/img/wn/${item.icon}.png`}
        width="50" height="50" loading="lazy" decoding="async" />;
    const description = item.description;
    if (!description) return null;
    if (/thunder/i.test(description)) return <LuCloudLightning />;
    if (/snow/i.test(description)) return <LuCloudSnow />;
    if (/drizzle|shower|rain/i.test(description)) return <LuCloudRain />;
    if (/fog/i.test(description)) return <LuCloudFog />;
    if (description === 'Overcast') return <LuCloud />;
    if (description === 'Partly cloudy') return <LuCloudSun />;
    if (/clear/i.test(description)) return <LuSun />;
    return null;
}

function ForecastDays({ forecast, hi }) {
    const locale = hi ? 'hi-IN' : 'en-IN';
    const day = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
    return (
        <section aria-labelledby="forecast-location" className="mt-7">
            <h2 id="forecast-location" className="section-title flex items-center gap-2">
                <LuMapPin aria-hidden="true" className="shrink-0" />{forecast.name}
            </h2>
            <p className="tool-caption mt-1">{hi ? 'हर दिन स्थानीय दोपहर के सबसे नज़दीक उपलब्ध अनुमान।' : 'Each day shows the available forecast closest to local noon.'}</p>
            <ul className="weather-days">
                {forecast.days.map((item) => (
                    <li key={item.local.toISOString()} className="panel">
                        <div>
                            <p className="font-semibold">{day.format(item.local)}</p>
                            <p className="tool-caption">{time.format(item.local)} {hi ? 'स्थानीय' : 'local'}</p>
                        </div>
                        <div>
                            <div className="weather-temp">
                                {Math.round(item.temperature)}°C
                                <span aria-hidden="true"><ForecastIcon item={item} /></span>
                            </div>
                            {item.description && <p className="capitalize">{hi ? descriptions[item.description] ?? item.description : item.description}</p>}
                        </div>
                        <div className="weather-metrics">
                            <p><LuDroplets aria-hidden="true" /> {hi ? 'नमी' : 'Humidity'} {item.humidity == null ? '—' : `${item.humidity}%`}</p>
                            <p><LuWind aria-hidden="true" /> {hi ? 'हवा' : 'Wind'} {item.wind == null ? '—' : `${item.wind} m/s`}</p>
                        </div>
                    </li>
                ))}
            </ul>
            <p className="tool-caption mt-3">
                {hi ? 'मौसम का स्रोत ' : 'Weather data provided by '}
                {forecast.source === 'Open-Meteo'
                    ? <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="tool-link">Open-Meteo</a>
                    : <a href="https://openweathermap.org/" target="_blank" rel="noreferrer" className="tool-link">OpenWeather</a>}
            </p>
        </section>
    );
}

function WeatherForecast({ city: profileCity = '', compact = false, language }) {
    const hi = language === 'hi';
    const title = hi ? 'मौसम पूर्वानुमान' : 'Weather forecast';
    const description = hi ? 'अगले पाँच दिनों का तापमान, नमी और हवा देखें।' : 'Check temperature, humidity and wind for the next five days.';
    const [city, setCity] = useState(profileCity);
    const [locations, setLocations] = useState([]);
    const [locationId, setLocationId] = useState('');
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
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
            setError(hi ? 'शहर का नाम लिखें।' : 'Enter a city name to get a forecast.');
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
                const fallback = hi ? 'पूर्वानुमान नहीं मिला। कुछ समय बाद फिर कोशिश करें।' : 'Could not load the forecast. Try again in a moment.';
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
        <div className="weather-tool">
            {compact ? <header className="mb-4">
                <h2 className="section-title">{title}</h2>
                <p className="tool-caption mt-1">{description}</p>
            </header> : <PageHeading title={title} description={description} />}
            <div className="panel weather-search">
                <form onSubmit={fetchForecast}>
                    <label htmlFor="forecast-city" className="tool-label">{hi ? 'शहर' : 'City'}</label>
                    <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                        <div className="relative flex-1 min-w-0">
                            <LuMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--green)]" aria-hidden="true" />
                            <input id="forecast-city" placeholder={hi ? 'शहर का नाम लिखें' : 'Enter a city'} value={city}
                                onChange={changeCity} required disabled={loading} className="tool-input" />
                        </div>
                        <button type="submit" disabled={loading || (locations.length > 0 && !selectedLocation)}
                            className="primary-button shrink-0">
                            <LuSearch aria-hidden="true" />
                            {loading ? (hi ? 'खोज रहे हैं…' : 'Getting forecast…') : (hi ? 'पूर्वानुमान देखें' : 'Get forecast')}
                        </button>
                    </div>
                    {locations.length > 0 && (
                        <div className="mt-4">
                            <label htmlFor="forecast-location-choice" className="tool-label">{hi ? 'स्थान चुनें' : 'Choose location'}</label>
                            <select id="forecast-location-choice" value={locationId} required disabled={loading}
                                onChange={(event) => {
                                    setLocationId(event.target.value);
                                    setForecast(null);
                                    setError('');
                                }}
                                className="tool-input mt-2">
                                <option value="">{hi ? 'सही स्थान चुनें' : 'Select a matching location'}</option>
                                {locations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                            </select>
                        </div>
                    )}
                    {error && <p role="alert" className="tool-error">{error}</p>}
                </form>
                <span aria-hidden="true" className="tool-art" />
            </div>
            <div aria-live="polite">
                {loading && <span className="skeleton mt-4" />}
                {locations.length > 0 && !locationId && <span className="sr-only">{hi ? 'स्थान चुनें' : 'Choose a matching location'}</span>}
                {forecast && <ForecastDays forecast={forecast} hi={hi} />}
            </div>
        </div>
    );
}

export default WeatherForecast;
