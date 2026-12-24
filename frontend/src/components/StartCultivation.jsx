import { useState } from 'react';
import { LuCalendarDays, LuSprout } from 'react-icons/lu';
import { formatDate, shift } from './calendarTools';

const moreCrops = ['Chickpea','Pigeon pea','Black gram','Mung bean','Kidney bean','Jute','Sugarcane','Mustard',
    'Tomato','Watermelon','Banana','Mango','Coffee','Papaya','Orange','Coconut','Grapes','Apple'];

export default function StartCultivation({ hi, seed, farms, today, guides, aliases, save, pending, cancel }) {
    const [farmId, setFarmId] = useState(seed?.farmId || farms[0]?.id || '');
    const farm = farms.find(f => f.id === farmId);
    const initialArea = farm && seed?.farmId === farm.id && seed.area > 0 && seed.area <= farm.area_hectares
        ? seed.area : farm?.area_hectares;
    const [crop, setCrop] = useState(seed?.crop || '');
    const [sown, setSown] = useState(today);
    const [duration, setDuration] = useState(null);
    const name = crop.trim().toLowerCase();
    const guide = aliases[name] || Object.keys(guides).find(key => key.toLowerCase() === name);
    const range = Object.hasOwn(guides, guide) ? guides[guide] : null;
    const days = duration ?? (range ? Math.round((range[0] + range[1]) / 2) : '');
    const validDate = /^\d{4}-\d\d-\d\d$/.test(sown) && sown >= '1900-01-01' && sown <= '9900-12-31';
    const target = validDate && Number.isInteger(+days) && days >= 7 && days <= 3650 ? shift(sown, +days) : null;
    const choose = value => { setCrop(value); setDuration(null); };
    function submit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save('', { farm_id:farmId, crop:crop.trim(), variety:form.get('variety').trim(),
            area_hectares:Number(form.get('area')), sown, days:Number(days) });
    }

    return <form className="panel season-form" onSubmit={submit}>
        <div className="season-line"><h2 className="section-title">{hi?'खेती शुरू करें':'Start cultivation'}</h2>
            <button className="outline-button" disabled={pending} type="button" onClick={cancel}>{hi?'रद्द करें':'Cancel'}</button>
        </div>
        {seed?.choices?.length > 0 && <div className="season-line season-chips">
            <small>{hi?'सुझाई गई फसलें':'Recommended crops'}</small>
            {seed.choices.map(c => <button key={c} type="button" aria-pressed={c === crop} onClick={() => choose(c)}>{c}</button>)}
        </div>}
        <div className="season-inputs">
            <label>{hi?'खेत':'Farm'}
                <select value={farmId} required onChange={e => setFarmId(e.target.value)}>
                    <option value="">{hi?'खेत चुनें':'Choose a farm'}</option>
                    {farms.map(f => <option key={f.id} value={f.id}>{f.name} · {f.location}</option>)}
                </select>
            </label>
            <label>{hi?'क्षेत्रफल (हेक्टेयर)':'Area (hectares)'}
                <input name="area" type="number" key={farmId} step="any" min="0" max={farm?.area_hectares}
                    required defaultValue={initialArea} />
            </label>
            <label>{hi?'फसल':'Crop'}
                <input required list="season-crops" maxLength={80} pattern=".*\S.*" value={crop}
                    placeholder={hi?'फसल चुनें या लिखें':'Choose or type any crop'} onChange={e => choose(e.target.value)}/>
                <datalist id="season-crops">{[...Object.keys(guides), ...moreCrops].sort().map(c => <option key={c} value={c}/>)}</datalist>
            </label>
            <label>{hi?'किस्म (वैकल्पिक)':'Variety (optional)'}<input name="variety" maxLength={80}/></label>
            <label>{hi?'बुवाई की तारीख':'Sowing date'}
                <input type="date" min="1900-01-01" max="9900-12-31" value={sown} required onChange={e => setSown(e.target.value)}/>
            </label>
            <label>{hi?'कटाई तक दिन':'Days to harvest'}
                <input type="number" required min="7" max="3650" value={days} placeholder="7–3650" onChange={e => setDuration(e.target.value)} />
            </label>
        </div>
        <div className="season-preview" aria-live="polite">
            <LuCalendarDays size={22} aria-hidden="true"/>
            <div><strong>{target ? (hi?'अनुमानित कटाई · ':'Estimated harvest · ') + formatDate(target, hi)
                : (hi?'अपनी किस्म के अनुसार अवधि भरें।':'Enter the duration for your variety.')}</strong>
                {range && validDate && <p>{guide === 'Maize' && (hi?'दाने की मक्का · ':'Grain maize · ')}
                    <a href="https://www.fao.org/4/s2022e/s2022e07.htm" target="_blank" rel="noreferrer">
                        {hi?'FAO संदर्भ':'FAO reference'}</a> · {range.join('–')} {hi?'दिन':'days'} · {formatDate(shift(sown, range[0]), hi)} – {formatDate(shift(sown, range[1]), hi)}
                </p>}
                <p>{range && duration === null ? (hi?'शुरुआती अवधि इस सीमा का औसत है। ':'The suggested duration is the midpoint of this range. ') : ''}
                    {hi?'बीज के पैकेट या स्थानीय सलाह से अवधि की पुष्टि करें।':'Check the duration against the seed packet or local advice.'}</p>
                {crop.trim() && (!range || days < range[0] || days > range[1]) &&
                    <p>{hi?'इस अवधि के लिए वृद्धि के चरण स्वयं दर्ज करें। कैलेंडर में नियमित निरीक्षण होंगे।':
                        'No stage estimates for this duration. The calendar includes routine checks and manual growth logging.'}</p>}
                {farm && <p>{hi?'सिंचाई':'Irrigation'} · {farm.irrigation === 'available' ? (hi?'उपलब्ध':'Available')
                    : farm.irrigation === 'unavailable' ? (hi?'वर्षा पर निर्भर':'Rainfed') : (hi?'अनिश्चित':'Uncertain')}</p>}
                {target && target < today && <p role="alert">{hi?'अनुमानित कटाई बीत चुकी है। तारीख जाँचें।':'Estimated harvest has passed. Check the dates.'}</p>}
            </div>
        </div>
        <button className="primary-button" disabled={pending || !farm || !target || target < today || !crop.trim()}>
            <LuSprout/>{pending ? (hi?'सहेज रहे हैं…':'Saving…') : (hi?'कैलेंडर बनाएँ':'Create calendar')}
        </button>
    </form>;
}
