import { LuCalendarDays, LuCloudSun } from 'react-icons/lu';
import { useEffect, useRef, useState } from 'react';
import { findIndiaDistrictLocations } from '../indiaDistrictLocations';
import { getSowingForecast } from '../sowingForecast';
import { evaluateSowingPlan } from '../sowingRisks';

const IMD_FORECAST_URL = 'https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_level_wx_forecast.php';
const fields = 'plan-input';
const dateFormat = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});
const dateInputFormat = new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
});
const riskStatus = {
    warning: { label: 'Weather risk', className: 'bg-red-50 text-red-900' },
    caution: { label: 'Check conditions', className: 'bg-amber-50 text-amber-900' },
    info: { label: 'Field check', className: 'bg-stone-100 text-slate-700' },
};

function forecastDate(value) {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? 'Date unavailable' : dateFormat.format(date);
}

function measure(value, unit) {
    return Number.isFinite(value) ? `${value} ${unit}` : 'Unavailable';
}

function ForecastDays({ days }) {
    if (days.length === 0) return null;

    return (
        <ul className="forecast-strip" aria-label="Forecast days">
            {days.map((day) => (
                <li key={day.date} >
                    <p className="flex gap-2 items-center font-semibold"><LuCloudSun /><time dateTime={day.date}>{forecastDate(day.date)}</time></p>
                    <dl className="mt-2 space-y-1 text-slate-700">
                        <div className="flex justify-between gap-2"><dt>Rain</dt><dd>{measure(day.rainMm, 'mm')}</dd></div>
                        <div className="flex justify-between gap-2"><dt>High</dt><dd>{measure(day.maxC, '°C')}</dd></div>
                        <div className="flex justify-between gap-2"><dt>Low</dt><dd>{measure(day.minC, '°C')}</dd></div>
                    </dl>
                </li>
            ))}
        </ul>
    );
}

function CropWeatherRisks({ cropRisks }) {
    return (
        <div className="mt-5">
            <h4 className="font-semibold text-slate-900">Weather checks by crop</h4>
            <ul className="crop-compare mt-3">
                {cropRisks.map(({ crop, flags }) => {
                    const level = flags.some((flag) => flag.level === 'warning') ? 'warning'
                        : flags.some((flag) => flag.level === 'caution') ? 'caution' : 'info';
                    const status = riskStatus[level];
                    return (
                        <li key={crop} className="rounded-xl border border-stone-200 bg-surface p-4 text-sm">
                            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                                <h5 className="text-base font-semibold capitalize text-slate-900">{crop}</h5>
                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                            </div>
                            <ul className="space-y-2 text-slate-700">
                                {flags.map(({ id, title, detail }) => (
                                    <li key={id}>
                                        <p className="font-semibold text-slate-900">{title}</p>
                                        <p>{detail}</p>
                                    </li>
                                ))}
                            </ul>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function SowingPlanner({ city = '', crops, initialLocation, initialIrrigation = 'uncertain', onDistrictSelected, hi = false }) {
    const [query, setQuery] = useState(city || initialLocation?.label || '');
    const [locations, setLocations] = useState(() => initialLocation ? [initialLocation] : []);
    const [locationId, setLocationId] = useState(() => initialLocation?.id || '');
    const [date, setDate] = useState(() => dateInputFormat.format(new Date()));
    const [irrigation, setIrrigation] = useState(initialIrrigation);
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
    const today = dateInputFormat.format(new Date());
    const selectedLocation = locations.find((location) => location.id === locationId);
    const plan = forecast && date >= today ? evaluateSowingPlan(forecast, date, irrigation, crops) : null;

    useEffect(() => () => request.current?.abort(), []);

    function changeQuery(event) {
        setQuery(event.target.value);
        setLocations([]);
        setLocationId('');
        setForecast(null);
        setError('');
    }

    async function checkSowingWeather(event) {
        event.preventDefault();
        if (request.current || (locations.length > 1 && !selectedLocation)) return;
        const name = query.trim();
        if (!name || date < today) {
            setError('Enter a district or nearby city and select today or a later sowing date.');
            return;
        }

        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setForecast(null);
        setError('');
        try {
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
            let location = selectedLocation;
            if (!location) {
                const matches = await findIndiaDistrictLocations(name, signal);
                if (controller.signal.aborted) return;
                if (!matches.length) throw new Error('No matching district. Try adding the state or enter a nearby city.');
                setLocations(matches);
                if (matches.length > 1) return;
                [location] = matches;
                setLocationId(location.id);
                onDistrictSelected?.(location);
            }

            const observation = await getSowingForecast(location, signal);
            if (!controller.signal.aborted) setForecast(observation);
        } catch (failure) {
            if (!controller.signal.aborted) {
                const fallback = 'Could not load sowing weather. Try again in a moment.';
                setError(failure instanceof Error && !(failure instanceof TypeError) && failure.name !== 'TimeoutError'
                    ? failure.message : fallback);
            }
        } finally {
            if (!controller.signal.aborted) setLoading(false);
            request.current = null;
        }
    }

    return (
        <section id="sowing-planner" aria-labelledby="sowing-planner-heading" className="panel">
            <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
                <div>
                    <h2 id="sowing-planner-heading" className="crop-tool-heading"><LuCalendarDays />{hi ? 'ज़िला बुवाई योजना' : 'District sowing planner'}</h2>
                    <p className="mt-1 text-sm text-slate-600">{hi ? 'बुवाई के दिन और अगले दो दिनों का मौसम देखें।' : 'Check the weather for your planned sowing date and the next two days.'}</p>
                </div>
                <a href={IMD_FORECAST_URL} target="_blank" rel="noreferrer" className="text-sm font-medium text-field underline underline-offset-2">
                    IMD district forecasts
                </a>
            </header>

            <form onSubmit={checkSowingWeather} className="mt-5 rounded-xl bg-stone-100 p-4" aria-label="Sowing weather inputs">
                <div className="crop-tool-form">
                    <div className="min-w-0">
                        <label htmlFor="sowing-district" className="block text-sm font-medium text-slate-700">{hi ? 'ज़िला या नज़दीकी शहर' : 'District or nearby city'}</label>
                        <input id="sowing-district" value={query} onChange={changeQuery} required disabled={loading} placeholder="e.g. Chhapra, Bihar" className={fields} />
                    </div>
                    <div className="min-w-0">
                        <label htmlFor="sowing-date" className="block text-sm font-medium text-slate-700">{hi ? 'बुवाई की तारीख' : 'Planned sowing date'}</label>
                        <input id="sowing-date" type="date" value={date} min={today} onChange={(event) => setDate(event.target.value)} required className={fields} />
                    </div>
                    <div className="min-w-0">
                        <label htmlFor="sowing-irrigation" className="block text-sm font-medium text-slate-700">{hi ? 'सिंचाई' : 'Irrigation'}</label>
                        <select id="sowing-irrigation" value={irrigation} onChange={(event) => setIrrigation(event.target.value)} className={fields}>
                            <option value="uncertain">{hi ? 'पता नहीं' : 'Not sure'}</option>
                            <option value="available">{hi ? 'उपलब्ध' : 'Available'}</option>
                            <option value="unavailable">{hi ? 'वर्षा आधारित' : 'Rainfed'}</option>
                        </select>
                    </div>
                    <button type="submit" disabled={loading || (locations.length > 1 && !selectedLocation)}
                        className="primary-button">
                        {loading ? (hi ? 'जाँच रहे हैं…' : 'Checking weather…') : (hi ? 'बुवाई का मौसम देखें' : 'Check sowing weather')}
                    </button>
                </div>
                {locations.length > 1 && (
                    <div className="mt-3 max-w-xl">
                        <label htmlFor="sowing-location" className="block text-sm font-medium text-slate-700">Choose district location</label>
                        <select id="sowing-location" value={locationId} onChange={(event) => {
                            setLocationId(event.target.value);
                            setForecast(null);
                            setError('');
                            const location = locations.find((item) => item.id === event.target.value);
                            if (location) onDistrictSelected?.(location);
                        }} required disabled={loading} className={fields}>
                            <option value="">Select a matching location</option>
                            {locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}
                        </select>
                    </div>
                )}
                {selectedLocation && locations.length === 1 && (
                    <p className="mt-2 text-sm text-slate-600">Using {selectedLocation.label}</p>
                )}
                {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
            </form>

            {plan && (
                <section aria-labelledby="sowing-forecast-heading" className="mt-5" aria-live="polite">
                    <h3 id="sowing-forecast-heading" className="text-base font-semibold text-slate-900">
                        Forecast point near {forecast.locationLabel}
                    </h3>
                    {plan.coverage === 'unavailable' && (
                        <p role="status" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                            Forecast unavailable for this sowing window.
                            {plan.availableThrough && ` Forecast data currently extends through ${forecastDate(plan.availableThrough)}.`}
                            {' Check again closer to your planned date.'}
                        </p>
                    )}
                    {plan.coverage === 'partial' && (
                        <p role="status" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                            Part of this three-day window has forecast data. Review the available days and check again for the full window.
                        </p>
                    )}
                    {plan.coverage !== 'unavailable' && (
                        <>
                            <ForecastDays days={plan.days} />
                            {plan.cropRisks.length > 0 && <CropWeatherRisks cropRisks={plan.cropRisks} />}
                        </>
                    )}
                    <p className="mt-4 text-xs text-slate-600">
                        Forecast source{' '}
                        <a href={forecast.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-field underline underline-offset-2">{forecast.source}</a>
                    </p>
                </section>
            )}
        </section>
    );
}

export default SowingPlanner;
