import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { API_URL } from '../config';
import { getCurrentWeather } from '../currentWeather';
import SoilCardScanner from './SoilCardScanner';

const SowingPlanner = lazy(() => import('./SowingPlanner'));
const MandiPrices = lazy(() => import('./MandiPrices'));
const CropProfitability = lazy(() => import('./CropProfitability'));

const cropImages = {
    rice: 'https://images.unsplash.com/photo-1536053296406-53f39f4e8d8f?auto=format&w=700&q=75',
    cotton: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&w=700&q=75',
    maize: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&w=700&q=75',
    mango: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&w=700&q=75',
};

const fields = [
    { key: 'N', label: 'Nitrogen (N)', translation: 'nitrogen', sensor: 'nitrogen', unit: 'mg/kg', min: 0 },
    { key: 'P', label: 'Phosphorus (P)', translation: 'phosphorus', sensor: 'phosphorus', unit: 'mg/kg', min: 0 },
    { key: 'K', label: 'Potassium (K)', translation: 'potassium', sensor: 'potassium', unit: 'mg/kg', min: 0 },
    { key: 'pH', label: 'Soil pH', sensor: 'ph', min: 0, max: 14 },
    { key: 'rainfall', label: 'Seasonal rainfall (mm)', translation: 'seasonalRainfall', min: 0 },
    { key: 'temperature', label: 'Temperature (°C)', sensor: 'temperature', min: -50, max: 60 },
    { key: 'Area_in_hectares', label: 'Area (hectares)', min: 0 },
];

const fieldClass = 'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20';

function CropResult({ result, t, profitabilityOpen, onOpenProfitability, onCropHealth }) {
    const { recommended_crop: crop, confidence, top_predictions: suggestions = [],
        predictions: yieldPredictions = [], fertilizer_recommendation: fertilizers = [] } = result;
    const image = cropImages[crop.toLowerCase()];

    return (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7" aria-labelledby="crop-result">
            <h2 id="crop-result" className="text-sm font-semibold text-emerald-900">Recommended crop</h2>
            <p className="mt-1 text-3xl font-semibold capitalize text-slate-900">{crop}</p>
            {confidence && <p className="mt-1 text-sm text-slate-600">Model confidence {confidence}</p>}
            {image && <img src={image} alt="" loading="lazy" decoding="async" className="mt-5 h-36 w-full rounded-xl object-cover sm:h-44" />}

            {suggestions.length > 0 && (
                <div className="mt-6">
                    <h3 className="text-base font-semibold text-slate-900">Top suggestions</h3>
                    <ol className="mt-2 divide-y divide-stone-100">
                        {suggestions.map(({ crop: name, probability }) => {
                            const estimatedYield = yieldPredictions.find((item) => item.Crop === name)?.Predicted_Yield_t_ha;
                            return (
                                <li className="flex items-center justify-between gap-3 py-2.5 text-sm" key={name}>
                                    <div>
                                        <span className="font-medium capitalize text-slate-800">{name}</span>
                                        {Number.isFinite(estimatedYield) && (
                                            <p className="text-xs text-slate-600">{t.predictedYield || 'Predicted yield'} {estimatedYield} t/ha</p>
                                        )}
                                    </div>
                                    <span className="font-semibold tabular-nums text-emerald-900">{probability}</span>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            )}

            {fertilizers.length > 0 && (
                <div className="mt-5 rounded-xl bg-stone-100 p-4">
                    <h3 className="text-base font-semibold text-slate-900">Fertilizer guidance</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                        {fertilizers.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                </div>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
                <a href="#sowing-planner" className="inline-flex min-h-10 items-center rounded-lg border border-emerald-800 px-3.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                    Plan sowing
                </a>
                <a href="#mandi-prices" className="inline-flex min-h-10 items-center rounded-lg border border-emerald-800 px-3.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                    Mandi prices
                </a>
                <button type="button" aria-expanded={profitabilityOpen}
                    aria-controls={profitabilityOpen ? 'crop-profitability' : undefined} onClick={onOpenProfitability}
                    className="inline-flex min-h-10 items-center rounded-lg bg-[#174b35] px-3.5 text-sm font-semibold text-white hover:bg-emerald-900">
                    Compare profitability
                </button>
                {onCropHealth && (
                    <button type="button" onClick={() => onCropHealth(crop)}
                        className="inline-flex min-h-10 items-center rounded-lg border border-emerald-800 px-3.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                        Check crop health
                    </button>
                )}
            </div>
        </section>
    );
}

function CropRecommendation({ city = '', weather, sensorPrefill, onRecommendation, onCropHealth, t = {} }) {
    const [form, setForm] = useState(() => {
        const initial = { Crop_Type: sensorPrefill?.season || 'kharif', Area_in_hectares: 1 };
        for (const { key, sensor } of fields) {
            if (key !== 'Area_in_hectares') {
                initial[key] = Number.isFinite(sensorPrefill?.[sensor]) ? sensorPrefill[sensor] : '';
            }
        }
        return initial;
    });
    const [result, setResult] = useState(null);
    const [profitabilityOpen, setProfitabilityOpen] = useState(false);
    const [sowingDistrict, setSowingDistrict] = useState(null);
    const [predictionError, setPredictionError] = useState('');
    const [predicting, setPredicting] = useState(false);
    const [weatherCity, setWeatherCity] = useState(city);
    const [weatherLocations, setWeatherLocations] = useState([]);
    const [weatherLocationId, setWeatherLocationId] = useState('');
    const [weatherMessage, setWeatherMessage] = useState(null);
    const [weatherLoading, setWeatherLoading] = useState(false);
    const predictionRequest = useRef(null);
    const weatherRequest = useRef(null);

    useEffect(() => () => {
        predictionRequest.current?.abort();
        weatherRequest.current?.abort();
    }, []);

    const handleChange = ({ target: { name, value } }) => {
        setForm((previous) => ({ ...previous, [name]: value }));
    };

    const applySoilCard = (values) => {
        setForm((previous) => ({ ...previous, ...values }));
        setPredictionError('');
        setResult(null);
    };

    const openProfitability = () => {
        setProfitabilityOpen(true);
        const panel = document.getElementById('crop-profitability');
        if (!panel) return;
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
    };

    const fetchTemperature = async (event) => {
        event.preventDefault();
        const location = weatherCity.trim();
        if (!location || weatherRequest.current) return;
        const selectedLocation = weatherLocations.find((item) => item.id === weatherLocationId);
        if (weatherLocations.length && !selectedLocation) return;

        const controller = new AbortController();
        weatherRequest.current = controller;
        setWeatherLoading(true);
        setWeatherMessage(null);
        try {
            const hasProfileWeather = location.toLowerCase() === city.trim().toLowerCase() && Number.isFinite(weather?.main?.temp);
            const reading = hasProfileWeather
                ? { name: weather.name || location, temperature: weather.main.temp }
                : await getCurrentWeather(location, AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]), selectedLocation);
            if (controller.signal.aborted) return;
            if (reading.locations) {
                setWeatherLocations(reading.locations);
                return;
            }
            setForm((previous) => ({ ...previous, temperature: reading.temperature }));
            setWeatherMessage({ text: `Temperature loaded for ${reading.name}.`, source: reading.source, error: false });
        } catch (requestError) {
            if (!controller.signal.aborted) {
                const message = requestError instanceof TypeError || requestError instanceof SyntaxError || requestError.name === 'TimeoutError'
                    ? 'Could not load the temperature. Try again or enter it manually.'
                    : requestError.message;
                setWeatherMessage({ text: message, error: true });
            }
        } finally {
            if (!controller.signal.aborted) setWeatherLoading(false);
            weatherRequest.current = null;
        }
    };

    const handlePredict = async (event) => {
        event.preventDefault();
        if (predictionRequest.current) return;

        const numericFields = fields.map(({ key }) => [key, Number(form[key])]);
        if (numericFields.some(([key, value]) => form[key] === '' || !Number.isFinite(value)) || Number(form.Area_in_hectares) <= 0) {
            setPredictionError('Complete all fields and enter an area greater than zero.');
            return;
        }

        const controller = new AbortController();
        predictionRequest.current = controller;
        setResult(null);
        setProfitabilityOpen(false);
        setPredictionError('');
        setPredicting(true);
        try {
            const inputs = Object.fromEntries(numericFields);
            const response = await fetch(`${API_URL}/predict`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ Crop_Type: form.Crop_Type, ...inputs }),
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.recommended_crop) {
                throw new Error(data?.error || 'Crop recommendations are temporarily unavailable.');
            }
            setResult({ ...data, fieldAreaHectares: inputs.Area_in_hectares });
            onRecommendation?.(data);
        } catch (requestError) {
            if (!controller.signal.aborted) {
                const message = requestError instanceof TypeError || requestError.name === 'TimeoutError'
                    ? 'Could not reach the prediction service. Try again.'
                    : requestError.message;
                setPredictionError(message);
            }
        } finally {
            if (!controller.signal.aborted) setPredicting(false);
            predictionRequest.current = null;
        }
    };

    const suggestedCrops = result?.recommended_crop
        ? [...new Set([result.recommended_crop, ...(result.top_predictions || []).map(({ crop }) => crop)].filter(Boolean))]
        : [];
    const plannerLocation = weatherLocations.find((location) => location.id === weatherLocationId
        && location.countryCode === 'IN' && location.district && location.state);

    return (
        <div className="space-y-5">
            <header>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{t.cropRecommendation || 'Crop Recommendation'}</h1>
                <p className="mt-2 text-sm text-slate-600">{t.cropRecommendationSubtitle || 'Enter your field conditions to compare suitable crops.'}</p>
            </header>
            {predictionError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">{predictionError}</p>}
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7" aria-labelledby="field-details">
                    <h2 id="field-details" className="text-xl font-semibold text-slate-900">Field details</h2>
                    {sensorPrefill && fields.some(({ sensor }) => Number.isFinite(sensorPrefill[sensor])) && (
                        <p className="mt-2 text-sm text-slate-600">{t.reviewSoilReadings || 'Review the prefilled readings and enter seasonal rainfall before continuing.'}</p>
                    )}
                    <SoilCardScanner onApply={applySoilCard} disabled={predicting} />
                    <form onSubmit={fetchTemperature} className="my-5 rounded-xl bg-stone-100 p-4">
                        <label htmlFor="recommendation-city" className="text-sm font-medium text-slate-700">Weather lookup city</label>
                        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                            <input id="recommendation-city" value={weatherCity} onChange={(event) => {
                                setWeatherCity(event.target.value);
                                setWeatherLocations([]);
                                setWeatherLocationId('');
                                setWeatherMessage(null);
                            }} required disabled={weatherLoading} placeholder="City, state or postal code" className={`${fieldClass} !mt-0 min-w-0`} />
                            <button type="submit" disabled={weatherLoading || (weatherLocations.length > 0 && !weatherLocationId)}
                                className="shrink-0 rounded-xl border border-emerald-800 px-3.5 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-55">
                                {weatherLoading ? 'Looking up…' : 'Get temperature'}
                            </button>
                        </div>
                        {weatherLocations.length > 0 && (
                            <div className="mt-3">
                                <label htmlFor="weather-location" className="text-sm font-medium text-slate-700">Choose location</label>
                                <select id="weather-location" value={weatherLocationId} required disabled={weatherLoading} className={fieldClass}
                                    onChange={(event) => {
                                        setWeatherLocationId(event.target.value);
                                        setWeatherMessage(null);
                                    }}>
                                    <option value="">Select a matching location</option>
                                    {weatherLocations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                                </select>
                            </div>
                        )}
                        {weatherMessage && (
                            <p className={`mt-2 text-sm ${weatherMessage.error ? 'text-red-800' : 'text-emerald-900'}`}
                                role={weatherMessage.error ? 'alert' : 'status'}>
                                {weatherMessage.text}
                                {weatherMessage.source === 'Open-Meteo' && (
                                    <> Weather data provided by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.</>
                                )}
                            </p>
                        )}
                    </form>

                    <form onSubmit={handlePredict} className="space-y-5">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="text-sm font-medium text-slate-700">
                                Crop season
                                <select name="Crop_Type" value={form.Crop_Type} onChange={handleChange} className={fieldClass}>
                                    <option value="kharif">Kharif</option>
                                    <option value="rabi">Rabi</option>
                                    <option value="zaid">Zaid</option>
                                </select>
                            </label>
                            {fields.map(({ key, label, translation, unit, min, max }) => (
                                <label key={key} className="text-sm font-medium text-slate-700">
                                    {t[translation] || label}
                                    {unit && <span className="ml-1 font-normal text-slate-600">({unit})</span>}
                                    <input type="number" step="any" name={key} value={form[key]} onChange={handleChange}
                                        min={min} max={max} required className={fieldClass} />
                                </label>
                            ))}
                        </div>
                        <button type="submit" disabled={predicting || weatherLoading}
                            className="w-full rounded-xl bg-[#174b35] px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                            {predicting ? 'Getting recommendation…' : t.getRecommendation || 'Recommend crop'}
                        </button>
                    </form>
                </section>

                {result?.recommended_crop && (
                    <CropResult result={result} t={t} profitabilityOpen={profitabilityOpen}
                        onOpenProfitability={openProfitability} onCropHealth={onCropHealth} />
                )}
            </div>
            {profitabilityOpen && suggestedCrops.length > 0 && (
                <Suspense fallback={<p id="crop-profitability" role="status">Loading profitability comparison…</p>}>
                    <CropProfitability crops={suggestedCrops} fieldAreaHectares={result.fieldAreaHectares} city={weatherCity}
                        initialLocation={plannerLocation} plannerLocation={sowingDistrict} />
                </Suspense>
            )}
            {suggestedCrops.length > 0 && (
                <Suspense fallback={<p id="sowing-planner" role="status">{t.loading || 'Loading the sowing planner…'}</p>}>
                    <SowingPlanner city={weatherCity} crops={suggestedCrops} initialLocation={plannerLocation} onDistrictSelected={setSowingDistrict} />
                </Suspense>
            )}
            {suggestedCrops.length > 0 && (
                <Suspense fallback={<p id="mandi-prices" role="status">{t.loading || 'Loading mandi prices…'}</p>}>
                    <MandiPrices city={weatherCity} crops={suggestedCrops} initialLocation={plannerLocation} plannerLocation={sowingDistrict} />
                </Suspense>
            )}
        </div>
    );
}

export default CropRecommendation;
