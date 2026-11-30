import { useEffect, useId, useRef, useState } from 'react';
import { API_URL } from '../config';
import { findIndiaDistrictLocations } from '../indiaDistrictLocations';
import { formatMandiDate, mandiEstimateError } from '../utils/mandiPrices';

const catalogUrl = 'https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi';
const fieldClass = 'mt-1 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20';
const priceFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function isIndianDistrict(location) {
    return location?.countryCode === 'IN' && Boolean(location.district && location.state);
}

function isSameDistrict(first, second) {
    return first?.state === second?.state && first?.district === second?.district;
}

async function fetchMandiPrices(location, crop, signal) {
    const params = new URLSearchParams({ state: location.state, district: location.district, crop });
    const response = await fetch(`${API_URL}/api/mandi-prices?${params}`, { signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.records)) {
        throw new Error(result?.error || 'Could not load mandi prices. Try again in a moment.');
    }
    return result;
}

function MarketReports({ result, onApplyPrice }) {
    const headingId = useId();
    const [feedback, setFeedback] = useState(null);
    const { records, scope, reason, district, state, crop, commodity, partial, source, source_url, lookback_days: lookbackDays } = result;
    const recent = Number.isFinite(lookbackDays) ? ` in the last ${lookbackDays} days` : '';
    const Heading = onApplyPrice ? 'h4' : 'h3';

    function applyPrice(record, rowIndex) {
        const error = mandiEstimateError(record, lookbackDays);
        if (error) {
            setFeedback({ rowIndex, error: true, message: error });
            return;
        }
        const { modal_price: price, ...quote } = record;
        onApplyPrice(crop, price, { ...quote, commodity, state, scope, source, source_url, requestedDistrict: district });
        setFeedback({ rowIndex, message: `Applied ₹${priceFormat.format(price)}/quintal to the ${crop} estimate.` });
    }

    if (reason === 'unsupported_crop') {
        return <p role="status" className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">AGMARKNET has no matched commodity for {crop}. Select another recommended crop.</p>;
    }
    if (!records.length) {
        return <p role="status" className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">
            {partial ? `No ${commodity || crop} prices were found in the available reports for ${state}.`
                : `No ${commodity || crop} prices were reported in ${state}${recent}.`}
        </p>;
    }

    return (
        <section aria-labelledby={headingId} className="mt-5">
            <Heading id={headingId} className="text-base font-semibold text-slate-900">{commodity || crop} prices in {scope === 'state' ? state : `${district}, ${state}`}</Heading>
            {scope === 'state' && (
                <p role="status" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                    {partial ? `Showing available markets across ${state}. Check again for ${district} reports.`
                        : `Showing markets across ${state} because ${district} has no reports for this crop${recent}.`}
                </p>
            )}
            <div className="mt-3 hidden grid-cols-[1.3fr_1fr_1fr_1fr] gap-3 px-4 text-xs font-semibold text-slate-600 sm:grid" aria-hidden="true">
                <span>Market</span><span>Variety</span><span>Trade date</span><span>Modal price</span>
            </div>
            <ul aria-label="Mandi price reports" className="mt-2 space-y-2">
                {records.map((record, index) => {
                    const date = formatMandiDate(record.date);
                    const estimateError = onApplyPrice ? mandiEstimateError(record, lookbackDays) : '';
                    return (
                        <li key={`${record.market}-${record.variety}-${record.date}-${index}`} className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
                            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[1.3fr_1fr_1fr_1fr]">
                                <div className="min-w-0">
                                    <dt className="text-xs font-medium text-slate-600 sm:sr-only">Market</dt>
                                    <dd className="break-words font-semibold text-slate-900">{record.market}</dd>
                                    {record.district && <dd className="break-words text-xs text-slate-600">{record.district}</dd>}
                                </div>
                                <div className="min-w-0">
                                    <dt className="text-xs font-medium text-slate-600 sm:sr-only">Variety</dt>
                                    <dd className="break-words text-slate-700">{record.variety || 'Variety unavailable'}</dd>
                                    {record.grade && <dd className="break-words text-xs text-slate-600">Grade {record.grade}</dd>}
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-slate-600 sm:sr-only">Trade date</dt>
                                    <dd className="text-slate-700"><time dateTime={record.date}>{date}</time></dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-slate-600 sm:sr-only">Modal price</dt>
                                    <dd className="font-semibold text-emerald-900">{priceFormat.format(record.modal_price)} {record.unit}</dd>
                                    {Number.isFinite(record.min_price) && Number.isFinite(record.max_price) && (
                                        <dd className="text-xs text-slate-600">Range {priceFormat.format(record.min_price)}–{priceFormat.format(record.max_price)}</dd>
                                    )}
                                </div>
                            </dl>
                            {onApplyPrice && (
                                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                                    {feedback?.rowIndex === index && (
                                        <p role={feedback.error ? 'alert' : 'status'} className={`mr-auto text-sm ${feedback.error ? 'text-red-800' : 'text-emerald-900'}`}>
                                            {feedback.message}
                                        </p>
                                    )}
                                    {estimateError ? <p className="text-xs text-slate-600">{estimateError}</p> : (
                                        <button type="button"
                                            className="min-h-10 rounded-lg border border-emerald-800 px-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
                                            aria-label={`Use price from ${record.market}, ${record.variety || 'variety unavailable'}, ${date}`}
                                            onClick={() => applyPrice(record, index)}>Use price</button>
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

export default function MandiPrices({ city = '', crops = [], initialLocation, plannerLocation, onApplyPrice }) {
    const id = useId();
    const isProfitability = Boolean(onApplyPrice);
    const Heading = isProfitability ? 'h3' : 'h2';
    const verifiedLocation = isIndianDistrict(initialLocation) ? initialLocation : null;
    const [query, setQuery] = useState(city || verifiedLocation?.label || '');
    const [locations, setLocations] = useState(() => verifiedLocation ? [verifiedLocation] : []);
    const [locationId, setLocationId] = useState(verifiedLocation?.id || '');
    const [districtEdited, setDistrictEdited] = useState(false);
    const [chosenCrop, setChosenCrop] = useState(crops[0] || '');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
    const preferredDistrict = isProfitability && !districtEdited && isIndianDistrict(plannerLocation) ? plannerLocation : null;
    const districtQuery = preferredDistrict?.label ?? query;
    const districtOptions = preferredDistrict ? [preferredDistrict] : locations;
    const selectedLocation = preferredDistrict ?? locations.find(({ id }) => id === locationId);
    const crop = crops.includes(chosenCrop) ? chosenCrop : crops[0] || '';
    const canUsePlannerLocation = isIndianDistrict(plannerLocation) && !isSameDistrict(plannerLocation, selectedLocation);
    const resultMatchesSelection = result?.crop === crop && isSameDistrict(result?.location, selectedLocation);
    const visibleResult = isProfitability && !resultMatchesSelection ? null : result?.reports;

    useEffect(() => () => {
        request.current?.controller.abort();
        request.current = null;
    }, []);

    useEffect(() => {
        const pending = request.current;
        if (isProfitability && pending && (pending.crop !== crop || !isSameDistrict(pending.preferredDistrict, preferredDistrict))) {
            pending.controller.abort();
        }
    }, [crop, isProfitability, preferredDistrict]);

    function resetPriceResults() {
        request.current?.controller.abort();
        request.current = null;
        setLoading(false);
        setResult(null);
        setError('');
    }

    function changeQuery(event) {
        resetPriceResults();
        setDistrictEdited(true);
        setQuery(event.target.value);
        setLocations([]);
        setLocationId('');
    }

    async function checkPrices(event) {
        event.preventDefault();
        if (request.current || (districtOptions.length > 1 && !selectedLocation)) return;
        const search = districtQuery.trim();
        if (!search || !crop) {
            setError('Enter a district or nearby city and choose a crop.');
            return;
        }

        const controller = new AbortController();
        const pending = { controller, crop, preferredDistrict };
        request.current = pending;
        setLoading(true);
        setResult(null);
        setError('');
        try {
            let location = selectedLocation;
            if (!location) {
                const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
                const matches = await findIndiaDistrictLocations(search, signal);
                if (controller.signal.aborted) return;
                if (matches.length === 0) throw new Error('No matching district. Try adding the state or enter a nearby city.');
                setLocations(matches);
                if (matches.length > 1) return;
                [location] = matches;
                setLocationId(location.id);
            }

            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
            const reports = await fetchMandiPrices(location, crop, signal);
            if (!controller.signal.aborted) setResult({ reports, location, crop });
        } catch (failure) {
            if (!controller.signal.aborted) {
                const unexpected = !(failure instanceof Error) || failure instanceof TypeError || failure.name === 'TimeoutError';
                setError(unexpected ? 'Could not load mandi prices. Try again in a moment.' : failure.message);
            }
        } finally {
            if (request.current === pending) {
                request.current = null;
                setLoading(false);
            }
        }
    }

    return (
        <section id={isProfitability ? undefined : 'mandi-prices'} aria-labelledby={`${id}-heading`}
            className={isProfitability ? 'pt-4' : 'scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7'}>
            <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
                <div>
                    <Heading id={`${id}-heading`} className={`${isProfitability ? 'text-base' : 'text-xl'} font-semibold text-slate-900`}>
                        {isProfitability ? 'Mandi prices for estimates' : 'Nearby mandi prices'}
                    </Heading>
                    <p className="mt-1 text-sm text-slate-600">{isProfitability
                        ? 'Choose a recent wholesale report to prefill a crop’s selling price.'
                        : 'Compare reported wholesale prices for a recommended crop.'}</p>
                </div>
                <a href={catalogUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-emerald-900 underline underline-offset-2">AGMARKNET data</a>
            </header>

            <form onSubmit={checkPrices} className="mt-5 rounded-xl bg-stone-100 p-4" aria-label="Mandi price search">
                <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                        <label htmlFor={`${id}-district`} className="block text-sm font-medium text-slate-700">District or nearby city</label>
                        <input id={`${id}-district`} value={districtQuery} onChange={changeQuery} required placeholder="e.g. Chhapra, Bihar" className={fieldClass} />
                    </div>
                    <div className="min-w-0">
                        <label htmlFor={`${id}-crop`} className="block text-sm font-medium text-slate-700">Recommended crop</label>
                        <select id={`${id}-crop`} value={crop} required className={`${fieldClass} capitalize`} onChange={(event) => {
                            resetPriceResults();
                            setChosenCrop(event.target.value);
                        }}>
                            {crops.map((name) => <option key={name} value={name}>{name}</option>)}
                        </select>
                    </div>
                    <button type="submit" disabled={!crop || loading || (districtOptions.length > 1 && !selectedLocation)}
                        className="min-h-10 rounded-xl bg-[#174b35] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                        {loading ? 'Checking prices…' : 'Check mandi prices'}
                    </button>
                </div>
                {districtOptions.length > 1 && (
                    <div className="mt-3 max-w-xl">
                        <label htmlFor={`${id}-location`} className="block text-sm font-medium text-slate-700">Choose district location</label>
                        <select id={`${id}-location`} value={locationId} required className={fieldClass} onChange={(event) => {
                            resetPriceResults();
                            setLocationId(event.target.value);
                        }}>
                            <option value="">Select a matching location</option>
                            {districtOptions.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}
                        </select>
                    </div>
                )}
                {selectedLocation && districtOptions.length === 1 && <p className="mt-2 text-sm text-slate-600">Using {selectedLocation.label}</p>}
                {canUsePlannerLocation && (
                    <button type="button" className="mt-2 text-sm font-medium text-emerald-900 underline underline-offset-2" onClick={() => {
                        resetPriceResults();
                        setDistrictEdited(false);
                        setQuery(plannerLocation.label);
                        setLocations([plannerLocation]);
                        setLocationId(plannerLocation.id);
                    }}>Use sowing district</button>
                )}
                <div aria-live="polite">
                    {loading && <p className="sr-only">Checking mandi prices</p>}
                    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
                </div>
            </form>

            <div aria-live="polite">
                {visibleResult?.partial && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Some reporting days could not be checked. Try again for broader coverage.</p>}
                {visibleResult && <MarketReports result={visibleResult} onApplyPrice={onApplyPrice} />}
                {visibleResult?.source_via && visibleResult.source_via_url?.startsWith('https://') && (
                    <p className="mt-3 text-xs text-slate-600">
                        AGMARKNET reports via{' '}
                        <a href={visibleResult.source_via_url} target="_blank" rel="noreferrer" className="font-medium text-emerald-900 underline underline-offset-2">{visibleResult.source_via}</a>.
                    </p>
                )}
            </div>
        </section>
    );
}
