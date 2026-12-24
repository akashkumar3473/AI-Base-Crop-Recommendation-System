import { useEffect, useRef, useState } from 'react';
import {
    LuArchive, LuCheck, LuHistory, LuLandPlot, LuMapPin, LuPencil, LuPlus, LuRotateCcw, LuSprout, LuX,
} from 'react-icons/lu';
import { Loading, PageHeading } from './Interface';
import './MyFarms.css';

const acresPerHectare = 2.47105381467165;
const testDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
const tests = [
    ['nitrogen', 'Nitrogen (N)', 'नाइट्रोजन (N)'],
    ['phosphorus', 'Phosphorus (P)', 'फॉस्फोरस (P)'],
    ['potassium', 'Potassium (K)', 'पोटैशियम (K)'],
    ['ph', 'Soil pH', 'मिट्टी का pH'],
];

function irrigationLabels(hi) {
    return {
        uncertain: hi ? 'पता नहीं' : 'Not sure',
        available: hi ? 'उपलब्ध' : 'Available',
        unavailable: hi ? 'वर्षा आधारित' : 'Rainfed',
    };
}

function formatArea(value, hi) {
    return Number.isFinite(value) ? value.toLocaleString(hi ? 'hi-IN' : 'en-IN', { maximumSignificantDigits: 5 }) : '—';
}

function FarmEditor({ farm, city, hi, onClose, onSave, pending, failure }) {
    const dialog = useRef(null);
    const [area, setArea] = useState(farm.area_hectares ?? '');
    const [unit, setUnit] = useState('ha');
    const hectares = Number(area) / (unit === 'ha' ? 1 : acresPerHectare);
    const validArea = hectares > 0 && hectares <= 1000000;
    const title = farm.id ? (hi ? 'खेत संपादित करें' : 'Edit farm') : (hi ? 'खेत जोड़ें' : 'Add farm');
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        element.querySelector('input').focus();
        return () => element.close();
    }, []);

    function submit(event) {
        event.preventDefault();
        if (pending) return;
        if (!validArea) {
            event.currentTarget.elements.area.focus();
            return;
        }
        const data = new FormData(event.currentTarget);
        const body = {
            name: data.get('name').trim(),
            location: data.get('location').trim(),
            // Avoid floating point noise from acre conversion in editable inputs.
            area_hectares: unit === 'acres' ? Number(hectares.toPrecision(8)) : hectares,
            irrigation: data.get('irrigation'),
            soil_type: data.get('soil_type').trim(),
            current_crop: data.get('current_crop').trim(),
            previous_crop: data.get('previous_crop').trim(),
            soil_test_date: data.get('soil_test_date') || null,
        };
        for (const [key] of tests) {
            body[key] = data.get(key) === '' ? null : Number(data.get(key));
        }
        onSave(farm.id, body);
    }

    return (
        <dialog ref={dialog} className="farm-editor" aria-labelledby="farm-editor-title"
            onCancel={event => { if (pending) event.preventDefault(); else onClose(); }}>
            <form onSubmit={submit} autoComplete="off">
                <header>
                    <h2 id="farm-editor-title"><LuLandPlot aria-hidden="true" />{title}</h2>
                    <button type="button" className="icon-button" aria-label={hi ? 'बंद करें' : 'Close'}
                        disabled={pending} onClick={onClose}><LuX /></button>
                </header>
                <div className="farm-editor-body">
                    <fieldset className="farm-inputs" disabled={pending}>
                        <legend className="sr-only">{hi ? 'खेत का विवरण' : 'Farm details'}</legend>
                        <label>{hi ? 'खेत का नाम' : 'Farm name'}
                            <input name="name" required pattern=".*\S.*" maxLength={100} defaultValue={farm.name}
                                placeholder={hi ? 'जैसे, नदी किनारे का खेत' : 'e.g. Riverside field'} />
                        </label>
                        <label>{hi ? 'ज़िला या नज़दीकी शहर' : 'District or nearby city'}
                            <input name="location" required pattern=".*\S.*" maxLength={200} defaultValue={farm.location ?? city} />
                        </label>
                        <div className="farm-size">
                            <label>{hi ? 'क्षेत्रफल' : 'Area'}
                                <input name="area" type="number" inputMode="decimal" step="any" required
                                    aria-invalid={area !== '' && !validArea} aria-describedby="farm-size-note"
                                    value={area} onChange={e => setArea(e.target.value)} />
                            </label>
                            <label>{hi ? 'इकाई' : 'Unit'}
                                <select name="unit" value={unit} onChange={e => setUnit(e.target.value)}>
                                    <option value="ha">{hi ? 'हेक्टेयर' : 'Hectares'}</option>
                                    <option value="acres">{hi ? 'एकड़' : 'Acres'}</option>
                                </select>
                            </label>
                            <p id="farm-size-note" aria-live="polite" className={area !== '' && !validArea ? 'farm-invalid' : ''}>
                                {validArea && (unit === 'ha'
                                    ? '≈ ' + formatArea(hectares * acresPerHectare, hi) + (hi ? ' एकड़' : ' acres')
                                    : '≈ ' + formatArea(hectares, hi) + (hi ? ' हेक्टेयर' : ' ha'))}
                                {area !== '' && !validArea && (hi ? 'क्षेत्रफल 0 से अधिक और 10,00,000 हेक्टेयर तक रखें।' : 'Enter more than 0 and up to 1,000,000 hectares.')}
                            </p>
                        </div>
                        <label>{hi ? 'सिंचाई' : 'Irrigation'}
                            <select name="irrigation" defaultValue={farm.irrigation || 'uncertain'}>
                                {Object.entries(irrigationLabels(hi)).map(([key, label]) =>
                                    <option key={key} value={key}>{label}</option>)}
                            </select>
                        </label>
                    </fieldset>
                    <fieldset className="farm-inputs" disabled={pending}>
                        <legend>{hi ? 'फसल और मिट्टी' : 'Crops and soil'} <span>{hi ? '(वैकल्पिक)' : '(optional)'}</span></legend>
                        <label>{hi ? 'वर्तमान फसल' : 'Current crop'}
                            <input name="current_crop" maxLength={80} defaultValue={farm.current_crop} />
                        </label>
                        <label>{hi ? 'पिछली फसल' : 'Previous crop'}
                            <input name="previous_crop" maxLength={80} defaultValue={farm.previous_crop} />
                        </label>
                        <label>{hi ? 'मिट्टी का प्रकार' : 'Soil type'}
                            <input name="soil_type" maxLength={80} defaultValue={farm.soil_type} />
                        </label>
                        <label>{hi ? 'मिट्टी जाँच की तारीख' : 'Soil test date'}
                            <input name="soil_test_date" type="date" max={testDate.format(new Date())}
                                defaultValue={farm.soil_test_date ?? ''} />
                        </label>
                        <p className="farm-test-note" id="farm-test-note">
                            {hi ? 'N, P, K केवल mg/kg में भरें। जिन मानों का पता नहीं, उन्हें खाली छोड़ें।'
                                : 'Enter N, P and K in mg/kg only. Leave any unknown readings blank.'}
                        </p>
                        <div className="farm-tests">
                            {tests.map(([key, english, hindi]) => (
                                <label key={key}>{hi ? hindi : english}
                                    <input name={key} type="number" inputMode="decimal" min={0} max={key === 'ph' ? 14 : 1000}
                                        step="any" defaultValue={farm[key] ?? ''} aria-describedby="farm-test-note"
                                        placeholder={key === 'ph' ? '0 – 14' : 'mg/kg'} />
                                </label>
                            ))}
                        </div>
                    </fieldset>
                </div>
                <footer>
                    {failure && <p role="alert" className="farm-invalid">{failure}</p>}
                    <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
                        {hi ? 'रद्द करें' : 'Cancel'}
                    </button>
                    <button type="submit" className="primary-button" disabled={pending}>
                        <LuCheck aria-hidden="true" />
                        {pending ? (hi ? 'सहेज रहे हैं…' : 'Saving…') : (hi ? 'खेत सहेजें' : 'Save farm')}
                    </button>
                </footer>
            </form>
        </dialog>
    );
}

function FarmCard({ onCultivate, farm, hi, pending, onEdit, onArchive, onRecommend, onHistory }) {
    const edit = hi ? 'खेत संपादित करें' : 'Edit farm';
    const archive = hi ? 'खेत संग्रह में रखें' : 'Archive farm';
    const date = new Date(farm.soil_test_date + 'T00:00:00Z');
    const hasTest = tests.some(([key]) => farm[key] != null);
    return (
        <article className="panel farm-card" aria-labelledby={'field-' + farm.id}>
            <header>
                <span className="farm-icon"><LuLandPlot aria-hidden="true" /></span>
                <div>
                    <h2 className="section-title" id={'field-' + farm.id}>{farm.name}</h2>
                    <p><LuMapPin aria-hidden="true" />{farm.location}</p>
                </div>
                {!farm.archived && <>
                    <button type="button" className="icon-button" aria-label={edit} title={edit}
                        disabled={pending} onClick={() => onEdit(farm)}><LuPencil /></button>
                    <button type="button" className="icon-button" aria-label={archive} title={archive}
                        disabled={pending} onClick={() => onArchive(farm)}><LuArchive /></button>
                </>}
            </header>
            <dl className="farm-details">
                <div>
                    <dt>{hi ? 'क्षेत्रफल' : 'Area'}</dt>
                    <dd>{formatArea(farm.area_hectares, hi)} {hi ? 'हेक्टेयर' : 'ha'}
                        <small> · {formatArea(farm.area_hectares * acresPerHectare, hi)} {hi ? 'एकड़' : 'acres'}</small>
                    </dd>
                </div>
                <div><dt>{hi ? 'सिंचाई' : 'Irrigation'}</dt><dd>{irrigationLabels(hi)[farm.irrigation]}</dd></div>
                <div><dt>{hi ? 'वर्तमान फसल' : 'Current crop'}</dt><dd>{farm.current_crop || '—'}</dd></div>
                <div><dt>{hi ? 'पिछली फसल' : 'Previous crop'}</dt><dd>{farm.previous_crop || '—'}</dd></div>
            </dl>
            <section className="farm-soil">
                <h3>{hi ? 'मिट्टी' : 'Soil'}{farm.soil_type && ' · ' + farm.soil_type}
                    {Number.isFinite(date.getTime()) && <time dateTime={farm.soil_test_date}>
                        {date.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { timeZone: 'UTC', dateStyle: 'medium' })}
                    </time>}
                </h3>
                {hasTest ? <dl className="farm-tests">
                    {tests.map(([key, english, hindi]) => (
                        <div key={key}>
                            <dt>{hi ? hindi : english}</dt>
                            <dd>{farm[key] ?? '—'}{key !== 'ph' && farm[key] != null && <small> mg/kg</small>}</dd>
                        </div>
                    ))}
                </dl> : <p>{hi ? 'मिट्टी की जाँच के मान दर्ज नहीं हैं।' : 'No soil readings saved.'}</p>}
            </section>
            <footer>
                {farm.archived ? (
                    <button type="button" className="primary-button" disabled={pending} onClick={() => onArchive(farm)}>
                        <LuRotateCcw aria-hidden="true" />{hi ? 'खेत बहाल करें' : 'Restore farm'}
                    </button>
                ) : (
                    <button type="button" className="primary-button" disabled={pending} onClick={() => onRecommend(farm)}>
                        <LuSprout aria-hidden="true" />{hi ? 'फसल की सिफारिश लें' : 'Get recommendation'}
                    </button>
                )}
                {!farm.archived && <button type="button" className="outline-button" disabled={pending}
                    onClick={() => onCultivate(farm, farm.current_crop)}>
                    <LuPlus aria-hidden="true" />{hi ? 'खेती शुरू करें' : 'Start cultivation'}
                </button>}
                <button type="button" className="outline-button" onClick={() => onHistory(farm.id)}>
                    <LuHistory aria-hidden="true" />{hi ? 'इतिहास देखें' : 'View history'}
                </button>
            </footer>
        </article>
    );
}

export default function MyFarms({ onCultivate, language, user, farms, loading, error, onRefresh, onRecommend, onHistory, request }) {
    const hi = language === 'hi';
    const [archived, setArchived] = useState(false);
    const [editor, setEditor] = useState(null);
    const [status, setStatus] = useState('');
    const current = useRef(null);
    useEffect(() => () => current.current?.abort(), []);

    const pending = status === 'pending';
    const failure = {
        invalid: hi ? 'खेत का विवरण जाँचकर फिर कोशिश करें।' : 'Check your farm details and try again.',
        missing: hi ? 'खेत नहीं मिला। पृष्ठ फिर लोड करें।' : 'Farm unavailable. Reload this page.',
        error: hi ? 'बदलाव की पुष्टि नहीं हो सकी। फिर कोशिश करने से पहले अपने खेत जाँचें।'
            : 'Couldn’t confirm the change. Check your farms before trying again.',
    }[status];
    const notice = {
        archived: hi ? 'खेत संग्रह में रखा गया। इसे संग्रह से बहाल कर सकते हैं।' : 'Farm archived. You can restore it from Archived.',
        restored: hi ? 'खेत बहाल किया गया।' : 'Farm restored.',
        saved: hi ? 'खेत सहेजा गया।' : 'Farm saved.',
    }[status];
    const activeCount = farms.filter(farm => !farm.archived).length;
    const visible = farms.filter(farm => Boolean(farm.archived) === archived);

    function edit(farm) {
        setStatus('');
        setEditor(farm);
    }

    async function save(id, body) {
        if (current.current) return;
        const controller = new AbortController();
        current.current = controller;
        setStatus('pending');
        try {
            const result = await request(id ? '/api/farms/' + id : '/api/farms', {
                method: id ? 'PATCH' : 'POST', body, signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (!result?.farm?.id) throw new TypeError('Invalid farm response');
            setEditor(null);
            if (!body.archived) setArchived(false);
            setStatus(body.archived === true ? 'archived' : body.archived === false ? 'restored' : 'saved');
            onRefresh();
        } catch (err) {
            if (!controller.signal.aborted) setStatus(err.status === 400 ? 'invalid' : err.status === 404 ? 'missing' : 'error');
        } finally {
            current.current = null;
        }
    }

    const addButton = (
        <button type="button" className="primary-button" disabled={pending} onClick={() => edit({})}>
            <LuPlus aria-hidden="true" />{hi ? 'खेत जोड़ें' : 'Add farm'}
        </button>
    );
    return (
        <div className="my-farms">
            <PageHeading title={hi ? 'मेरे खेत' : 'My farms'}
                description={hi ? 'हर खेत की जानकारी, मिट्टी की जाँच और फसल के सुझाव एक साथ देखें।'
                    : 'Keep field details, soil readings and crop recommendations together for each farm.'}>
                {farms.length > 0 && !error && addButton}
            </PageHeading>
            {notice && <p className="farm-notice" role="status"><LuCheck aria-hidden="true" />{notice}</p>}
            {failure && !editor && <p role="alert" className="farm-failure">{failure}</p>}
            {error ? (
                <div className="panel farm-message">
                    <p role="alert">{hi ? 'खेतों की सूची लोड नहीं हो सकी।' : 'Couldn’t load your farms.'}</p>
                    <button type="button" className="outline-button" onClick={onRefresh}>{hi ? 'फिर कोशिश करें' : 'Try again'}</button>
                </div>
            ) : loading ? <Loading label={hi ? 'खेत लोड हो रहे हैं…' : 'Loading farms…'} />
                : !farms.length ? (
                    <section className="panel farm-welcome">
                        <div>
                            <span className="farm-icon"><LuLandPlot aria-hidden="true" /></span>
                            <h2>{hi ? 'अपना पहला खेत जोड़ें' : 'Add your first farm'}</h2>
                            <p>{hi ? 'नाम, जगह और क्षेत्रफल से शुरुआत करें। अगली बार फसल का सुझाव लेते समय ये मान फिर से भरने की ज़रूरत नहीं होगी।'
                                : 'Start with a name, location and area. When you plan a crop, we’ll fill in the area and any soil readings you save.'}</p>
                            {addButton}
                        </div>
                    </section>
                ) : (
                    <>
                        <div className="farm-filters" role="group" aria-label={hi ? 'खेत की स्थिति' : 'Farm status'}>
                            <button type="button" aria-pressed={!archived} onClick={() => setArchived(false)}>
                                {hi ? 'सक्रिय' : 'Active'} <span>{activeCount}</span>
                            </button>
                            <button type="button" aria-pressed={archived} onClick={() => setArchived(true)}>
                                {hi ? 'संग्रह' : 'Archived'} <span>{farms.length - activeCount}</span>
                            </button>
                        </div>
                        {!visible.length && <p className="panel farm-message">
                            {archived ? (hi ? 'संग्रह में कोई खेत नहीं है।' : 'No archived farms.')
                                : (hi ? 'नया खेत जोड़ें या संग्रह से कोई खेत बहाल करें।' : 'Add a farm or restore one from Archived.')}
                        </p>}
                        <div className="farm-grid">
                            {visible.map(farm => <FarmCard onCultivate={onCultivate} key={farm.id} farm={farm} hi={hi} pending={pending}
                                onRecommend={onRecommend} onHistory={onHistory} onEdit={edit}
                                onArchive={item => save(item.id, { archived: !item.archived })} />)}
                        </div>
                    </>
                )}
            {editor && <FarmEditor farm={editor} city={user.city} hi={hi} onClose={() => edit(null)}
                pending={pending} failure={failure} onSave={save} />}
        </div>
    );
}
