import { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { formatDate, stages, progress, observationStages } from './calendarTools';

export default function GrowthTracker({ cycle, today, hi, save, pending, locked, farm }) {
    const [logging, log] = useState(false);
    const [ending, end] = useState(false);
    const {elapsed,label,percent} = progress(cycle,today,hi);
    const rice = cycle.stages.some(stage => stage.name === 'ripening');
    async function observe(event) {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        if (await save('/observations',values)) log(false);
    }
    return <section className="panel season-growth">
        <div className="season-summary">
            <div className="season-line">
                <div><p className="eyebrow">{hi?'वृद्धि ट्रैकर':'Growth tracker'}</p>
                    <h2>{cycle.crop}{cycle.variety && ' · ' + cycle.variety}</h2>
                    <p>{farm?.name} · {farm?.location} · {cycle.area_hectares} ha</p>
                </div>
                <strong>{label}</strong>
            </div>
            <div className="season-line season-days">
                <span>{elapsed < 0 ? (hi ? 'बुवाई तक दिन · ' : 'Days until sowing · ') + -elapsed
                    : (hi?'बुवाई से दिन · ':'Days since sowing · ') + elapsed + ' / ' + cycle.days}</span>
                <span>{percent}% {hi?'समय बीता':'of planned time'}</span>
            </div>
            <progress aria-label={hi?'बीता समय':'Time elapsed'} value={percent} max="100"/>
            <div className="season-line">
                <small>{hi?'बुवाई':'Sowing'} · {formatDate(cycle.sown,hi)}</small>
                <small>{hi?'अनुमानित कटाई':'Estimated harvest'} · {formatDate(cycle.target,hi)}</small>
            </div>
        </div>
        <div className="season-record">
            {cycle.stages.length > 0 && <ol className={rice ? 'season-stages season-rice' : 'season-stages'}>
                {cycle.stages.map((s,i) => <li key={s.name}
                    className={!cycle.finished && s.day <= today && today < (cycle.stages[i+1]?.day || cycle.target) ? 'current' : ''}>
                    {stages[s.name][Number(hi)]}<small>{formatDate(s.day,hi)}</small></li>)}
            </ol>}
            <p>{hi?'ये समय के अनुमान हैं। खेत की वास्तविक स्थिति नीचे दर्ज करें।':'Dates and stages are estimates. Record what you see in the field below.'}
                {rice ? <> <a href="https://www.philrice.gov.ph/wp-content/uploads/2023/05/Rice-Breeding-Manual_May-2023.pdf#page=41" target="_blank" rel="noreferrer">
                    {hi?'उष्णकटिबंधीय धान का उदाहरण (PhilRice)':'Tropical rice example (PhilRice)'}</a></> :
                    cycle.stages.length > 0 && <> <a href="https://www.fao.org/4/s2022e/s2022e07.htm" target="_blank" rel="noreferrer">
                        {hi?'FAO संदर्भ':'FAO stage reference'}</a></>}</p>
            <div className="season-line">
                <h3 className="section-title">{hi?'खेत की टिप्पणियाँ':'Field observations'} ({cycle.observations.length})</h3>
                {!locked && elapsed >= 0 && !logging && <button className="outline-button" disabled={pending}
                    onClick={() => log(true)}><LuPlus/>{hi?'वृद्धि दर्ज करें':'Log growth'}</button>}
            </div>
            {!locked && elapsed < 0 && <p>{hi?'बुवाई से वृद्धि दर्ज कर सकते हैं।':'Growth logging opens on the sowing date.'}</p>}
            {!locked && logging && <form onSubmit={observe}>
                <div className="season-inputs">
                    <label>{hi?'निरीक्षण की तारीख':'Observed on'}<input name="day" type="date" required min={cycle.sown} max={today} defaultValue={today}/></label>
                    <label>{hi?'देखा गया चरण':'Observed stage'}<select required name="stage" defaultValue="">
                        <option value="" disabled>{hi?'चरण चुनें':'Choose a stage'}</option>
                        {observationStages.map(s => <option key={s} value={s}>{stages[s][Number(hi)]}</option>)}
                    </select></label>
                </div>
                <label>{hi?'टिप्पणी (वैकल्पिक)':'Notes (optional)'}<input name="note" maxLength={500}/></label>
                <div className="season-line">
                    <button disabled={pending} className="primary-button">{hi?'सहेजें':'Save observation'}</button>
                    <button disabled={pending} type="button" onClick={() => log(false)}>{hi?'रद्द करें':'Cancel'}</button>
                </div>
            </form>}
            {cycle.observations.length > 0 && <ul className="season-list">
                {[...cycle.observations].reverse().map(o => <li key={o.id}>
                    <strong>{stages[o.stage]?.[Number(hi)]}</strong> · {formatDate(o.day,hi)}{o.note && <p>{o.note}</p>}
                </li>)}
            </ul>}
            {cycle.finished ? <p>{hi?'समाप्त':'Ended'} · {formatDate(cycle.finished,hi)}</p> : locked ?
                <p>{hi?'बदलाव के लिए खेत बहाल करें।':'Restore this farm to make changes.'}</p> :
                ending ? <div className="season-line">
                    <p>{hi?'रिमाइंडर रुक जाएँगे। पुराना रिकॉर्ड केवल पढ़ सकेंगे।':'End reminders and keep this cycle as a read-only record?'}</p>
                    <button disabled={pending} className="outline-button" onClick={() => save('/finish',{confirm:true})}>{hi?'समाप्त करें':'Confirm end'}</button>
                    <button disabled={pending} onClick={() => end(false)}>{hi?'रद्द करें':'Cancel'}</button>
                </div> : <button className="season-end" disabled={pending} onClick={() => end(true)}>{hi?'फसल चक्र समाप्त करें':'End cycle'}</button>}
        </div>
    </section>;
}
