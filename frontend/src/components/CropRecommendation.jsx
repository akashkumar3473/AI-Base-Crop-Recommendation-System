import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import {
    LuArrowRight, LuCalendarDays, LuCheck, LuCloudSun, LuFlaskConical, LuMapPin, LuRadio, LuScanLine,
    LuStore, LuTrendingUp, LuHistory, LuLandPlot,
} from 'react-icons/lu';
import { getCurrentWeather } from '../currentWeather';
import { PageHeading, Loading } from './Interface';
import SoilCardScanner from './SoilCardScanner';
import './CropPlanning.css';

const SowingPlanner = lazy(() => import('./SowingPlanner'));
const MandiPrices = lazy(() => import('./MandiPrices'));
const CropProfitability = lazy(() => import('./CropProfitability'));

const fields = [
    { key: 'N', label: 'Nitrogen (N)', translation: 'nitrogen', sensor: 'nitrogen', unit: 'mg/kg', min: 0 },
    { key: 'P', label: 'Phosphorus (P)', translation: 'phosphorus', sensor: 'phosphorus', unit: 'mg/kg', min: 0 },
    { key: 'K', label: 'Potassium (K)', translation: 'potassium', sensor: 'potassium', unit: 'mg/kg', min: 0 },
    { key: 'pH', label: 'Soil pH', hindi: 'मिट्टी का pH', sensor: 'ph', min: 0, max: 14 },
    { key: 'rainfall', label: 'Seasonal rainfall', hindi: 'मौसमी वर्षा', unit: 'mm', min: 0 },
    { key: 'temperature', label: 'Temperature', hindi: 'तापमान', sensor: 'temperature', unit: '°C', min: -50, max: 60 },
    { key: 'Area_in_hectares', label: 'Area', hindi: 'क्षेत्रफल', unit: 'hectares', min: 0 },
];

const tools = {
    roi: ['Crop profitability', 'लाभ और लागत', 'compare yields, costs and returns', 'उपज, लागत और लाभ की तुलना करें'],
    sowing: ['District sowing planner', 'ज़िला बुवाई योजना', 'check local weather risks for sowing', 'बुवाई के समय मौसम के जोखिम जाँचें'],
    mandi: ['Nearby mandi prices', 'नज़दीकी मंडी भाव', 'find local wholesale prices', 'स्थानीय थोक भाव देखें'],
};

function sensorValues(snapshot) {
    return Object.fromEntries(fields.filter(({ sensor }) => sensor && Number.isFinite(snapshot?.[sensor]))
        .map(({ key, sensor }) => [key, snapshot[sensor]]));
}

function fieldInputs(farm, season) {
    // Start fresh each time so no reading from a different field carries over.
    return {
        Crop_Type: season, N: '', P: '', K: '', pH: '', rainfall: '', temperature: '',
        Area_in_hectares: farm?.area_hectares ?? 1, ...sensorValues(farm),
    };
}

function FarmPicker({ farmData, selected, onSelect, disabled, reused, hi }) {
    const { farms, loading, error, onRefresh } = farmData;
    const available = farms.filter(farm => !farm.archived);
    const saved = selected && available.find(farm => farm.id === selected.id);
    const changed = saved && ['location', 'area_hectares', 'nitrogen', 'phosphorus', 'potassium',
        'ph', 'soil_test_date', 'irrigation'].some(key => saved[key] !== selected[key]);
    return <section className="plan-farm panel" aria-labelledby="plan-farm-label">
        <div>
            <label className="crop-label" id="plan-farm-label" htmlFor="plan-farm">
                <LuLandPlot />{hi ? 'सहेजा हुआ खेत' : 'Saved farm'}
            </label>
            <select className="plan-input" id="plan-farm" disabled={disabled || loading}
                value={selected?.id || ''} onChange={event => onSelect(available.find(f => f.id === event.target.value))}>
                <option value="">{hi ? 'बिना खेत चुने' : 'No farm selected'}</option>
                {selected && !saved && <option value={selected.id} disabled>{selected.name}</option>}
                {available.map(farm => <option key={farm.id} value={farm.id}>{farm.name} · {farm.location}</option>)}
            </select>
        </div>
        <div className="plan-farm-info" role="status">
            {loading ? (hi ? 'खेत लोड हो रहे हैं…' : 'Loading farms…') :
                error ? <>{hi ? 'खेत लोड नहीं हुए।' : 'Could not load farms.'} <button type="button" onClick={onRefresh}>{hi?'फिर कोशिश करें':'Try again'}</button></> :
                selected && !saved ? (hi ? 'यह खेत अब उपलब्ध नहीं है। दूसरा खेत चुनें या बिना खेत के जारी रखें।' :
                    'This farm is unavailable. Choose a different farm or clear the selection.') :
                changed ? <>{hi ? 'खेत का विवरण बदल गया है। नीचे पुराने मान हैं। ' :
                    'The farm was edited. Your inputs still use earlier values. '}
                    <button type="button" disabled={disabled} onClick={() => onSelect(saved)}>
                        {hi ? 'नए मान भरें और मौसम के मान हटाएँ' : 'Reload farm and clear weather'}
                    </button></> :
                reused ? (hi ? 'पिछली सिफारिश के मान भरे गए हैं। मौसम और मिट्टी के मान जाँच लें।' :
                    'Using historical inputs. Review the weather and soil readings before getting a new result.') :
                selected ? <>
                    {hi ? 'खेत का क्षेत्रफल और उपलब्ध मान भरे गए हैं।' : 'Area and available soil readings filled in.'}
                    {selected.soil_test_date && <span> {hi ? 'मिट्टी की जाँच' : 'Soil test'} · <time dateTime={selected.soil_test_date}>{selected.soil_test_date}</time></span>}
                </> : available.length ? (hi ? 'खेत चुनने पर क्षेत्रफल और मिट्टी के मान बदलेंगे और मौसम के मान हटेंगे।' :
                    'Choosing a farm replaces the area and soil readings and clears the weather inputs.') :
                    (hi ? 'खेत सहेजें या अपने मान नीचे भरें।' : 'Save a farm for quicker planning or enter your details below.')}
        </div>
        <a href="#farms" className="outline-button">{hi?'मेरे खेत':'My farms'}<LuArrowRight/></a>
    </section>;
}

function focusPanel(id) {
    const node = document.getElementById(id);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: 'start' });
}

function cleanPrediction(data) {
    const list = (v) => Array.isArray(v) ? v : [];
    const hasText = (v) => typeof v === 'string' && v.trim();
    return {
        ...data,
        top_predictions: list(data.top_predictions).filter(item => hasText(item?.crop)),
        predictions: list(data.predictions).filter(item => hasText(item?.Crop)),
        fertilizer_recommendation: list(data.fertilizer_recommendation).filter(hasText),
    };
}

function asPercent(value) {
    if (typeof value !== 'string' || !/^\d+(\.\d+)?%$/.test(value)) return null;
    return parseFloat(value) <= 100 ? value : null;
}

const CropResult = memo(function CropResult({ onCultivate, result, t, hi, profitabilityOpen, onOpenProfitability, onCropHealth, changed }) {
    const { recommended_crop: crop, confidence, top_predictions: suggestions,
        predictions: yieldPredictions, fertilizer_recommendation: fertilizers } = result;

    return (
        <section className="panel crop-results" id="plan-result" tabIndex={-1} aria-labelledby="crop-result">
            {changed && <p className="crop-notice mb-4" role="status">{hi ? 'विवरण बदले हैं। नई सिफारिश प्राप्त करें।' :
                'Inputs changed. Get a new recommendation to update these results and planning tools.'}</p>}
            {result.history_saved === true ?
                <a className="plan-saved" href="#history"><LuHistory />{hi ? 'सहेजा गया · पिछली सिफारिशें देखें' : 'Saved · View history'}<LuArrowRight /></a> :
                <p className="crop-notice mb-4" role="status">{hi ? 'यह सिफारिश इतिहास में सहेजी नहीं जा सकी।' :
                    'This recommendation could not be saved to history.'}</p>}
            <div className="crop-feature">
                <div>
                    <h2 id="crop-result" className="eyebrow">{hi ? 'सुझाई गई फसल' : 'Recommended crop'}</h2>
                    <p className="text-3xl font-bold capitalize">{crop}</p>
                    {asPercent(confidence) && <p className="text-sm">{hi ? 'मॉडल का विश्वास' : 'Model confidence'} {confidence}</p>}
                </div>
                <span className="crop-art" aria-hidden="true" />
            </div>
            {suggestions.length > 0 && (
                <div className="mt-5">
                    <h3 className="section-title">{hi ? 'प्रमुख सुझाव' : 'Top suggestions'}</h3>
                    <ol className="mt-3 space-y-3">
                        {suggestions.map(({ crop: name, probability }, index) => {
                            const estimatedYield = yieldPredictions.find((item) => item.Crop === name)?.Predicted_Yield_t_ha;
                            return (
                                <li className="text-sm" key={name + index}>
                                    <div className="flex items-center justify-between gap-3 font-semibold capitalize">
                                        <span>{name}</span>
                                        <span className="tabular-nums text-field">{asPercent(probability)}</span>
                                    </div>
                                    {asPercent(probability) && <div className="crop-bar"><i style={{ width: probability }} /></div>}
                                    {Number.isFinite(estimatedYield) && (
                                        <p className="text-xs text-subtle">{t.predictedYield || 'Predicted yield'} {estimatedYield} t/ha</p>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            )}
            {fertilizers.length > 0 && (
                <div className="mt-5 rounded-xl bg-stone-100 p-4">
                    <h3 className="font-bold">{hi ? 'खाद की सलाह' : 'Fertilizer guidance'}</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                        {fertilizers.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                </div>
            )}
            <div className="crop-actions">
                <button className="primary-button" type="button" onClick={onCultivate}>
                    <LuCalendarDays />{hi ? 'खेती शुरू करें' : 'Start cultivation'}
                </button>
                <a href="#sowing" className="outline-button"><LuCalendarDays />{hi ? 'बुवाई योजना' : 'Plan sowing'}</a>
                <a href="#mandi" className="outline-button"><LuStore />{hi ? 'मंडी भाव' : 'Mandi prices'}</a>
                <button type="button" aria-expanded={profitabilityOpen}
                    aria-controls={profitabilityOpen ? 'crop-profitability' : undefined} onClick={onOpenProfitability}
                    className="primary-button"><LuTrendingUp />{hi ? 'लाभ की तुलना' : 'Compare profitability'}</button>
                {onCropHealth && (
                    <button type="button" onClick={() => onCropHealth(crop)} className="outline-button">
                        <LuScanLine />{hi ? 'फसल की जाँच' : 'Check crop health'}
                    </button>
                )}
            </div>
        </section>
    );
});

function CropRecommendation({ onCultivate, city = '', weather, sensorPrefill, sensorData, onRecommendation, onCropHealth, farmData, start,
    t = {}, language, active = true, tool = '', setPage }) {
    const hi = language === 'hi';
    const [selectedFarm, setSelectedFarm] = useState(start.farm);
    const [reused, setReused] = useState(Boolean(start.record));
    const [form, setForm] = useState(() => start.record?.inputs ?? {
        ...fieldInputs(start.farm, sensorPrefill?.season || 'kharif'), ...sensorValues(sensorPrefill),
    });
    const [appliedSnapshot, setAppliedSnapshot] = useState(sensorPrefill);
    const [lastPrefill, setLastPrefill] = useState(sensorPrefill);
    const [seasonEdited, setSeasonEdited] = useState(false);
    const [result, setResult] = useState(null);
    const [profitabilityOpen, setProfitabilityOpen] = useState(false);
    const showProfitability = profitabilityOpen || tool === 'roi';
    const [sowingDistrict, setSowingDistrict] = useState(null);
    const [predictionError, setPredictionError] = useState('');
    const [predicting, setPredicting] = useState(false);
    const [cityOverride, setCityOverride] = useState(start.farm?.location);
    const weatherCity = cityOverride ?? city;
    const [weatherLocations, setWeatherLocations] = useState([]);
    const [weatherLocationId, setWeatherLocationId] = useState('');
    const [weatherMessage, setWeatherMessage] = useState(null);
    const [weatherLoading, setWeatherLoading] = useState(false);
    const predictionRequest = useRef(null);
    const weatherRequest = useRef(null);
    const predictionForm = useRef(null);
    const snapshot = sensorData === undefined ? sensorPrefill : sensorData;
    // A dashboard action sends a fresh object. Keep existing manual edits until the farmer chooses Quick fill.
    if (sensorPrefill !== lastPrefill) {
        setLastPrefill(sensorPrefill);
        if (!selectedFarm && sensorPrefill && fields.every(({ key }) => key === 'Area_in_hectares' || form[key] === '')) {
            setForm({ ...form, ...sensorValues(sensorPrefill), Crop_Type: seasonEdited ? form.Crop_Type : sensorPrefill.season || form.Crop_Type });
            setAppliedSnapshot(sensorPrefill);
        }
    }
    const readings = sensorValues(snapshot);
    const canImport = Object.keys(readings).length > 0;
    const imported = Boolean(appliedSnapshot) && canImport && Object.entries(readings).every(([key, value]) => String(form[key]) === String(value));
    const pendingTool = !result && tools[tool];

    useEffect(() => () => {
        predictionRequest.current?.abort();
        weatherRequest.current?.abort();
    }, []);

    useEffect(() => {
        if (!active || predictionRequest.current) return;
        const destination = tool ? 'tool-' + tool : result ? 'plan-result' : null;
        if (!destination) return;
        const frame = requestAnimationFrame(() => {
            if (tool === 'roi' && result) setProfitabilityOpen(true);
            focusPanel(destination);
        });
        return () => cancelAnimationFrame(frame);
    }, [active, tool, result]);

    const handleChange = ({ target: { name, value } }) => {
        setForm((previous) => ({ ...previous, [name]: value }));
        if (name === 'temperature') setWeatherMessage(null);
        if (name === 'Crop_Type') setSeasonEdited(true);
        setPredictionError('');
    };

    function selectFarm(farm) {
        setSelectedFarm(farm);
        setReused(false);
        setPredictionError('');
        setResult(null);
        onRecommendation(null);
        setProfitabilityOpen(false);
        setSowingDistrict(null);
        if (!farm) return; // Detach without losing any entered measurements.
        setForm(fieldInputs(farm, form.Crop_Type));
        setAppliedSnapshot(null);
        setCityOverride(farm.location);
        setWeatherLocations([]);
        setWeatherLocationId('');
        setWeatherMessage(null);
    }

    const applySoilCard = (values) => {
        setForm((previous) => ({ ...previous, ...values }));
        setPredictionError('');
        setResult(null);
    };

    const openProfitability = () => {
        setProfitabilityOpen(true);
        if (tool === 'roi') focusPanel('tool-roi');
        else setPage?.('roi');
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
            if (!Number.isFinite(reading.temperature)) throw new TypeError();
            setForm((previous) => ({ ...previous, temperature: reading.temperature }));
            setWeatherMessage({ text: hi ? `${reading.name} का तापमान ${reading.temperature} °C भरा गया।` : `Temperature loaded for ${reading.name}. ${reading.temperature} °C`, source: reading.source, error: false });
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
        if (predictionRequest.current || weatherRequest.current) return;

        const numericFields = fields.map(({ key }) => [key, Number(form[key])]);
        if (numericFields.some(([key, value]) => form[key] === '' || !Number.isFinite(value)) || Number(form.Area_in_hectares) <= 0) {
            setPredictionError('Complete all fields and enter an area greater than zero.');
            return;
        }

        const controller = new AbortController();
        predictionRequest.current = controller;
        setResult(null);
        setSowingDistrict(null);
        setProfitabilityOpen(false);
        setPredictionError('');
        setPredicting(true);
        try {
            const inputs = Object.fromEntries(numericFields);
            const data = await farmData.request('/predict', {
                method: 'POST',
                body: { Crop_Type: form.Crop_Type, ...inputs, farm_id: selectedFarm?.id },
                signal: controller.signal,
            });
            if (typeof data?.recommended_crop !== 'string' || !data.recommended_crop.trim()) {
                throw new Error(data?.error || 'Crop recommendations are temporarily unavailable.');
            }
            if (controller.signal.aborted) return;
            const prediction = cleanPrediction(data);
            setResult({ ...prediction, fieldAreaHectares: inputs.Area_in_hectares, inputs: form });
            onRecommendation?.(prediction);
            if (tool === 'soil' && window.location.hash === '#soil') setPage?.('recommendation');
        } catch (requestError) {
            if (!controller.signal.aborted) {
                if (selectedFarm && requestError.status === 404) farmData.onRefresh();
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

    const invalid = (field) => {
        if (form[field.key] === '') return false;
        const n = Number(form[field.key]);
        return !Number.isFinite(n) || n < field.min || n > field.max || (field.key === 'Area_in_hectares' && !n);
    };
    const completed = fields.filter(field => form[field.key] !== '' && !invalid(field)).length + 1;
    const inactiveFarm = selectedFarm && !farmData.loading && !farmData.error &&
        !farmData.farms.some(farm => farm.id === selectedFarm.id && !farm.archived);

    function input(key) {
        const field = fields.find(f => f.key === key);
        const label = t[field.translation] || (hi && field.hindi) || field.label;
        const unit = hi && key === 'Area_in_hectares' ? 'हेक्टेयर' : field.unit;
        return <div>
            <label className="crop-label" htmlFor={'plan-' + key}>{label}
                {unit && <span> ({unit})</span>}
            </label>
            <input className="plan-input" type="number" step="any" id={'plan-' + key} name={key}
                disabled={predicting || (weatherLoading && key === 'temperature')}
                required value={form[key]} onChange={handleChange} min={field.min} max={field.max}
                aria-invalid={invalid(field) || undefined} aria-describedby={invalid(field) ? key + '-error' : undefined}
                placeholder={key === 'pH' ? '0 – 14' : undefined} />
            {invalid(field) && <p id={key + '-error'} className="text-red-800 text-xs mt-1">
                {hi ? 'मान सीमा' : 'Valid range'} {field.max != null ? field.min + ' – ' + field.max : key === 'Area_in_hectares' ? '> 0' : '≥ 0'}
            </p>}
        </div>;
    }

    const lookup = (
        <form onSubmit={fetchTemperature} className="crop-lookup">
            <label htmlFor="recommendation-city" className="crop-label"><LuMapPin aria-hidden="true" />{hi ? 'मौसम के लिए शहर' : 'Weather lookup city'}</label>
            <div className="crop-lookup-row">
                <input id="recommendation-city" value={weatherCity} onChange={(event) => {
                    setCityOverride(event.target.value);
                    setWeatherLocations([]);
                    setWeatherLocationId('');
                    setWeatherMessage(null);
                }} required disabled={weatherLoading} placeholder={hi ? 'शहर या पिन कोड' : 'City, state or postal code'} className="plan-input" />
                <button type="submit" disabled={predicting || weatherLoading || (weatherLocations.length > 0 && !weatherLocationId)}
                    className="outline-button">
                    {weatherLoading ? (hi ? 'खोज रहे हैं…' : 'Looking up…') : (hi ? 'तापमान भरें' : 'Get temperature')}
                </button>
            </div>
            {weatherLocations.length > 0 && (
                <div className="mt-3">
                    <label htmlFor="weather-location" className="crop-label">{hi ? 'स्थान चुनें' : 'Choose location'}</label>
                    <select id="weather-location" value={weatherLocationId} required disabled={weatherLoading} className="plan-input"
                        onChange={(event) => {
                            setWeatherLocationId(event.target.value);
                            setWeatherMessage(null);
                        }}>
                        <option value="">{hi ? 'सही स्थान चुनें' : 'Select a matching location'}</option>
                        {weatherLocations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                </div>
            )}
            {weatherMessage && (
                <p className={`mt-2 text-sm ${weatherMessage.error ? 'text-red-800' : 'text-field'}`}
                    role={weatherMessage.error ? 'alert' : 'status'}>
                    {weatherMessage.text}
                    {weatherMessage.source === 'Open-Meteo' && (
                        <> Weather data provided by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.</>
                    )}
                </p>
            )}
        </form>
    );

    return (
        <div className="crop-plan">
            <PageHeading eyebrow={hi ? 'खेती की योजना' : 'Season planning'}
                title={t.cropRecommendation || 'Crop recommendation'}
                description={hi ? 'मिट्टी और मौसम के अनुसार फसलों की तुलना करें।' : 'Compare crops for your soil, field size and growing season.'} />
            {pendingTool && <div className="panel crop-context" id={'tool-' + tool} tabIndex={-1}>
                <div><h2 className="section-title">{pendingTool[hi ? 1 : 0]}</h2>
                    <p>{hi ? 'पहले फसल की सिफारिश लें। फिर ' + pendingTool[3] + '।' :
                        'Get a recommendation first. Then ' + pendingTool[2] + ' for the suggested crops.'}</p>
                </div>
                <button type="button" className="primary-button" onClick={() => {
                    const missing = fields.find(f => form[f.key] === '' || invalid(f));
                    const target = predictionForm.current.elements.namedItem(missing?.key || 'Crop_Type');
                    target.focus();
                    target.scrollIntoView({ block: 'center' });
                }}>{hi ? 'खेत का विवरण भरें' : 'Enter field details'}<LuArrowRight /></button>
            </div>}
            <FarmPicker farmData={farmData} selected={selectedFarm} disabled={predicting || weatherLoading}
                onSelect={selectFarm} reused={reused} hi={hi} />
            <div className={'crop-layout' + (result ? ' has-result' : '')}>
                <section className="panel crop-fields" aria-labelledby="field-details">
                    <div className="crop-title">
                        <h2 id="field-details" className="section-title">{hi ? 'खेत का विवरण' : 'Field details'}</h2>
                        <span>{completed} / {fields.length + 1} {hi ? 'पूरे' : 'complete'}</span>
                    </div>
                    <div className="crop-bar"><i style={{ width: completed / (fields.length + 1) * 100 + '%' }} /></div>
                    <form onSubmit={handlePredict} ref={predictionForm}>
                        <div className="crop-group">
                            <h3><LuCalendarDays />{hi ? 'मौसम और क्षेत्रफल' : 'Season & area'}</h3>
                            <div className="crop-pair">
                                <label className="crop-label">
                                    {hi ? 'फसल का मौसम' : 'Crop season'}
                                    <select name="Crop_Type" value={form.Crop_Type} disabled={predicting} onChange={handleChange} className="plan-input">
                                        <option value="kharif">{hi ? 'खरीफ' : 'Kharif'}</option>
                                        <option value="rabi">{hi ? 'रबी' : 'Rabi'}</option>
                                        <option value="zaid">{hi ? 'ज़ायद' : 'Zaid'}</option>
                                        <option value="whole year">{hi ? 'पूरे वर्ष' : 'Whole year'}</option>
                                    </select>
                                </label>
                                {input('Area_in_hectares')}
                            </div>
                        </div>
                        <div className="crop-group">
                            <h3><LuFlaskConical />{hi ? 'मिट्टी की जाँच' : 'Soil readings'}</h3>
                            <p>{hi ? 'अपनी जाँच रिपोर्ट से मान भरें या मृदा कार्ड स्कैन करें।' : 'Use your soil test results or scan a Soil Health Card.'}</p>
                            <div className="crop-pair">{['N','P','K','pH'].map(key => <div key={key}>{input(key)}</div>)}</div>
                        </div>
                        <div className="crop-group">
                            <h3><LuCloudSun />{hi ? 'मौसम' : 'Weather conditions'}</h3>
                            <p>{hi ? 'फसल के पूरे मौसम की कुल वर्षा भरें।' : 'Enter total rainfall for the growing season, in millimetres.'}</p>
                            <div className="crop-pair">{input('rainfall')}{input('temperature')}</div>
                        </div>
                        <p className="plan-history-hint">{hi ? 'सिफारिश आपके निजी इतिहास में सहेजी जाएगी।' :
                            'Your recommendation will be saved to your private history.'}</p>
                        {predictionError && <p role="alert" className="crop-notice mb-3">{predictionError}</p>}
                        {inactiveFarm && <p role="alert" className="crop-notice mb-3">
                            {hi ? 'ऊपर कोई सक्रिय खेत चुनें या बिना खेत के जारी रखें।' : 'Choose an active farm above or clear the selection.'}
                        </p>}
                        <button type="submit" disabled={predicting || weatherLoading || inactiveFarm} className="primary-button w-full">
                            {predicting ? (hi ? 'सिफारिश मिल रही है…' : 'Getting recommendation…') : t.getRecommendation || 'Recommend crop'}
                            <LuArrowRight />
                        </button>
                    </form>
                </section>
                <div className="panel crop-imports">
                    <h2 className="section-title">{hi ? 'मान अपने आप भरें' : 'Quick fill'}</h2>
                    {canImport && <div className="crop-import-sensor">
                        <button type="button" className="outline-button" disabled={predicting || weatherLoading || imported}
                            onClick={() => {
                                setForm(current => ({ ...current, ...readings }));
                                setAppliedSnapshot(snapshot);
                                setWeatherMessage(null);
                                setPredictionError('');
                            }}>
                            {imported ? <LuCheck /> : <LuRadio />}
                            {imported ? (hi ? 'सेंसर के मान भरे गए' : 'Sensor readings applied') : (hi ? 'सेंसर के मान भरें' : 'Use sensor readings')}
                        </button>
                        <p>{imported ? t.reviewSoilReadings || 'Check these readings before continuing.' :
                            hi ? 'साझा सेंसर के मान मिट्टी व तापमान के मान बदल देंगे।' : 'Shared readings replace available soil and temperature values.'}</p>
                    </div>}
                    <SoilCardScanner onApply={applySoilCard} disabled={predicting} hi={hi} />
                    {lookup}
                </div>
                <div className="crop-outcome">
                    {result ? <CropResult result={result} t={t} hi={hi} profitabilityOpen={showProfitability}
                        changed={Object.keys(result.inputs).some(key => String(form[key]) !== String(result.inputs[key]))}
                        onCultivate={() => onCultivate(selectedFarm, result.recommended_crop, suggestedCrops, result.fieldAreaHectares)}
                        onOpenProfitability={openProfitability} onCropHealth={onCropHealth} /> :
                        predicting ? <Loading label={hi ? 'फसलों की तुलना हो रही है' : 'Comparing suitable crops'} /> :
                        <div className="crop-feature crop-guide">
                            <div>
                                <h2 className="section-title">{hi ? 'अगला चरण' : 'After your recommendation'}</h2>
                                <p>{hi ? 'बुवाई का मौसम और मंडी भाव देखें और संभावित लाभ की तुलना करें।' :
                                    'Check sowing weather, find mandi prices and compare potential profits.'}</p>
                            </div>
                            <span className="crop-art" aria-hidden="true" />
                        </div>}
                </div>
            </div>
            {result && <>
                {showProfitability && <div id="tool-roi" tabIndex={-1}>
                    <Suspense fallback={<Loading label={t.loading} />}>
                        <CropProfitability crops={suggestedCrops} fieldAreaHectares={result.fieldAreaHectares} city={weatherCity}
                            initialLocation={plannerLocation} plannerLocation={sowingDistrict} hi={hi} />
                    </Suspense>
                </div>}
                <div id="tool-sowing" tabIndex={-1}>
                    <Suspense fallback={<Loading label={t.loading} />}>
                        <SowingPlanner city={weatherCity} crops={suggestedCrops} initialLocation={plannerLocation}
                            initialIrrigation={selectedFarm?.irrigation} onDistrictSelected={setSowingDistrict} hi={hi} />
                    </Suspense>
                </div>
                <div id="tool-mandi" tabIndex={-1}>
                    <Suspense fallback={<Loading label={t.loading} />}>
                        <MandiPrices city={weatherCity} crops={suggestedCrops} initialLocation={plannerLocation} plannerLocation={sowingDistrict} hi={hi} />
                    </Suspense>
                </div>
            </>}
        </div>
    );
}

export default CropRecommendation;
