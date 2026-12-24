import { useEffect, useId, useRef, useState } from 'react';
import {
    LuArrowRight, LuChevronDown, LuChevronLeft, LuChevronRight, LuHistory, LuLandPlot, LuPlus, LuSprout,
} from 'react-icons/lu';
import translations from '../translations';
import { Loading, PageHeading } from './Interface';
import './HistoryPage.css';

const seasons = {
    kharif: ['Kharif', 'खरीफ'], rabi: ['Rabi', 'रबी'], zaid: ['Zaid', 'ज़ायद'], 'whole year': ['Whole year', 'पूरे वर्ष'],
};
const inputKeys = ['N', 'P', 'K', 'pH', 'temperature', 'rainfall', 'Area_in_hectares'];
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const percent = value => hasText(value) && /^\d+(\.\d+)?%$/.test(value) && parseFloat(value) <= 100 ? value : '—';
const amount = (value, unit = '') => Number.isFinite(value) ? String(value) + unit : '—';

function areaSummary(value, hi) {
    return Number.isFinite(value)
        ? value.toLocaleString(hi ? 'hi-IN' : 'en-IN', { maximumSignificantDigits: 6 }) + (hi ? ' हेक्टेयर' : ' ha')
        : '—';
}

function HistoryDetails({ result, inputs, season, hi }) {
    const t = translations[hi ? 'hi' : 'en'];
    const values = [
        [hi ? 'मौसम' : 'Season', season],
        [hi ? 'क्षेत्रफल' : 'Area', amount(inputs.Area_in_hectares, hi ? ' हेक्टेयर' : ' ha')],
        [t.temperature, amount(inputs.temperature, ' °C')],
        [hi ? 'मौसमी वर्षा' : 'Seasonal rainfall', amount(inputs.rainfall, ' mm')],
        [t.nitrogen, amount(inputs.N, ' mg/kg')],
        [t.phosphorus, amount(inputs.P, ' mg/kg')],
        [t.potassium, amount(inputs.K, ' mg/kg')],
        [hi ? 'मिट्टी का pH' : 'Soil pH', amount(inputs.pH)],
    ];
    const suggestions = Array.isArray(result.top_predictions) ? result.top_predictions.filter(row => hasText(row?.crop)) : [];
    const yields = Array.isArray(result.predictions) ? result.predictions : [];
    const guidance = Array.isArray(result.fertilizer_recommendation) ? result.fertilizer_recommendation.filter(hasText) : [];
    return <>
        <div className="history-columns">
            <section>
                <h3>{hi ? 'सहेजे गए मान' : 'Saved inputs'}</h3>
                <dl>{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            </section>
            {suggestions.length > 0 && <section>
                <h3>{hi ? 'प्रमुख सुझाव' : 'Top suggestions'}</h3>
                <table>
                    <thead><tr>
                        <th scope="col">{hi ? 'फसल' : 'Crop'}</th>
                        <th scope="col">{hi ? 'मॉडल का विश्वास' : 'Model confidence'}</th>
                        <th scope="col">{t.predictedYield} (t/ha)</th>
                    </tr></thead>
                    <tbody>{suggestions.map(({ crop, probability }, index) => {
                        const estimate = yields.find(row => row?.Crop === crop)?.Predicted_Yield_t_ha;
                        return <tr key={crop + index}>
                            <th scope="row">{crop}</th><td>{percent(probability)}</td><td>{amount(estimate)}</td>
                        </tr>;
                    })}</tbody>
                </table>
            </section>}
        </div>
        {guidance.length > 0 && <section className="history-guidance">
            <h3>{hi ? 'खाद की सलाह' : 'Fertilizer guidance'}</h3>
            <ul lang="en">{guidance.map((text, index) => <li key={index}>{text}</li>)}</ul>
        </section>}
    </>;
}

function HistoryItem({ item, farm, hi, dateFormat, onCultivate, onReuse }) {
    const [expanded, setExpanded] = useState(false);
    const detailsId = useId();
    const result = item.result ?? {};
    const inputs = item.inputs ?? {};
    const crop = hasText(result.recommended_crop) ? result.recommended_crop : (hi ? 'फसल उपलब्ध नहीं है' : 'Crop unavailable');
    const season = seasons[inputs.Crop_Type]?.[hi ? 1 : 0] || '—';
    const usable = season !== '—' && inputKeys.every(key => Number.isFinite(inputs[key]));
    const stamp = Date.parse(item.created_at);
    const savedFarm = hasText(item.farm_name) ? item.farm_name : farm?.name;
    return (
        <article className="panel history-item" aria-labelledby={detailsId + '-title'}>
            <header>
                <div className="history-crop">
                    <span aria-hidden="true"><LuSprout /></span>
                    <div id={detailsId + '-title'}>
                        <h2 className="section-title" lang={hasText(result.recommended_crop) ? 'en' : undefined}>{crop}</h2>
                        {Number.isFinite(stamp) && <time dateTime={item.created_at}>{dateFormat.format(stamp)}</time>}
                    </div>
                </div>
                <div className="history-field">
                    <strong>{savedFarm || (hi ? 'बिना खेत के' : 'No farm selected')}</strong>
                    <p>{season} · {areaSummary(inputs.Area_in_hectares, hi)}</p>
                </div>
                <button type="button" className="outline-button" aria-expanded={expanded} aria-controls={detailsId}
                    aria-describedby={detailsId + '-title'}
                    onClick={() => setExpanded(open => !open)}>
                    {expanded ? (hi ? 'विवरण छिपाएँ' : 'Hide details') : (hi ? 'विवरण देखें' : 'View details')}
                    <LuChevronDown aria-hidden="true" />
                </button>
            </header>
            <div id={detailsId} className="history-details" hidden={!expanded}>
                {expanded && <>
                    <HistoryDetails {...{ result, inputs, season, hi }} />
                    {farm && savedFarm !== farm.name && <p>{hi ? 'खेत का वर्तमान नाम' : 'Current farm name'} · {farm.name}</p>}
                    {farm?.archived && <p>{hi ? 'यह खेत संग्रह में है। नई सिफारिश इससे नहीं जुड़ेगी।' :
                        'This farm is archived. The new recommendation will start without a linked farm.'}</p>}
                    {hasText(result.recommended_crop) && !farm?.archived &&
                        <button type="button" className="outline-button" onClick={() => onCultivate(farm, crop,
                            Array.isArray(result.top_predictions) ? result.top_predictions.map(row => row?.crop).filter(hasText) : [],
                            inputs.Area_in_hectares)}>
                            {hi ? 'खेती शुरू करें' : 'Start cultivation'}
                        </button>}
                    {usable ? <button type="button" className="primary-button" disabled={Boolean(item.farm_id && !farm)}
                        onClick={() => onReuse(item)}>{hi ? 'इन्हीं मानों से फिर शुरू करें' : 'Reuse inputs'}<LuArrowRight aria-hidden="true" />
                    </button> : <p>{hi ? 'सभी मान उपलब्ध नहीं हैं। नई सिफारिश लें।' :
                        'Some inputs are missing. Start a new recommendation.'}</p>}
                </>}
            </div>
        </article>
    );
}

function HistoryResults({ request, hi, farmId, farms, onCultivate, onReuse, onClear }) {
    const [page, setPage] = useState(1);
    const [attempt, setAttempt] = useState(0);
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const top = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        const params = new URLSearchParams({ page });
        if (farmId) params.set('farm_id', farmId);
        request('/api/recommendations?' + params, { signal }).then(response => {
            if (signal.aborted) return;
            if (!Array.isArray(response.items) || response.items.some(item => !item?.id)
                || !Number.isInteger(response.total) || response.total < 0
                || !Number.isInteger(response.page_size) || response.page_size <= 0) {
                throw new TypeError('Invalid history');
            }
            setData(response);
        }).catch(() => {
            if (!signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [request, farmId, page, attempt]);

    function goTo(nextPage) {
        setData(null);
        setPage(nextPage);
        top.current?.focus({ preventScroll: true });
        top.current?.scrollIntoView({ block: 'start' });
    }

    if (failed) return <div className="panel">
        <p role="alert">{hi ? 'पिछली सिफारिशें लोड नहीं हो सकीं।' : 'Could not load recommendation history.'}</p>
        <button className="outline-button mt-4" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
            {hi ? 'फिर कोशिश करें' : 'Try again'}
        </button>
    </div>;
    const pages = data && Math.ceil(data.total / data.page_size);
    const dateFormat = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    return <div className="history-results" ref={top} tabIndex={-1}>
        {!data ? <Loading label={hi ? 'सिफारिशें लोड हो रही हैं…' : 'Loading recommendations…'} /> :
            !data.items.length ? <section className="panel history-empty">
                <LuHistory size={30} aria-hidden="true" />
                <h2 className="section-title">{farmId ? (hi ? 'इस खेत के लिए कोई सिफारिश नहीं है' : 'No recommendations for this farm') :
                    (hi ? 'अभी कोई सिफारिश नहीं है' : 'No recommendations yet')}</h2>
                {farmId ? <button className="outline-button" onClick={onClear}>{hi ? 'सभी खेत देखें' : 'Show all farms'}</button> :
                    <p>{hi ? 'नई सिफारिश मिलने पर वह यहाँ सहेजी जाएगी।' : 'Your next crop recommendation will be saved here.'}</p>}
            </section> : <>
                <p role="status">{hi ? data.total + (data.total === 1 ? ' सिफारिश' : ' सिफारिशें') + ' · सबसे नई पहले' :
                    data.total + (data.total === 1 ? ' recommendation' : ' recommendations') + ' · Newest first'}</p>
                {data.items.map(item => <HistoryItem key={item.id} {...{ item, hi, dateFormat, onCultivate, onReuse }}
                    farm={farms.find(farm => farm.id === item.farm_id)} />)}
                {pages > 1 && <nav aria-label={hi ? 'सिफारिशों के पृष्ठ' : 'Recommendation pages'}>
                    <button className="outline-button" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                        <LuChevronLeft aria-hidden="true" />{hi ? 'पीछे' : 'Previous'}
                    </button>
                    <span>{page} / {pages}</span>
                    <button className="outline-button" disabled={page >= pages} onClick={() => goTo(page + 1)}>
                        {hi ? 'आगे' : 'Next'}<LuChevronRight aria-hidden="true" />
                    </button>
                </nav>}
            </>}
    </div>;
}

export default function HistoryPage({ language, request, farms, loading, error, onRefresh, initialFarmId, onCultivate, onReuse, onRecommend }) {
    const hi = language === 'hi';
    const [farmId, setFarmId] = useState(initialFarmId || '');
    return <>
        <PageHeading eyebrow={hi ? 'खेती की योजना' : 'Season planning'}
            title={hi ? 'पिछली सिफारिशें' : 'Recommendation history'}
            description={hi ? 'पिछले नतीजे देखें या सहेजे गए मानों से फिर शुरू करें।' :
                'Review past results or reuse the same inputs for a new recommendation.'}>
            <button className="primary-button" onClick={onRecommend}><LuPlus aria-hidden="true" />
                {hi ? 'नई सिफारिश' : 'New recommendation'}</button>
        </PageHeading>
        <div className="history-filter">
            <label htmlFor="history-farm"><LuLandPlot aria-hidden="true" />{hi ? 'खेत' : 'Farm'}</label>
            <select id="history-farm" value={farmId} disabled={loading} onChange={e => setFarmId(e.target.value)}>
                <option value="">{hi ? 'सभी खेत' : 'All farms'}</option>
                {farms.map(farm => <option key={farm.id} value={farm.id}>
                    {farm.name}{farm.archived ? (hi ? ' (संग्रह में)' : ' (archived)') : ''}
                </option>)}
            </select>
            {error && <>
                <p role="alert">{hi ? 'खेत लोड नहीं हो सके।' : 'Could not load your farms.'}</p>
                <button className="outline-button" onClick={onRefresh}>{hi ? 'फिर कोशिश करें' : 'Retry farms'}</button>
            </>}
        </div>
        <HistoryResults key={farmId} {...{ request, hi, farmId, farms, onCultivate, onReuse }} onClear={() => setFarmId('')} />
    </>;
}
