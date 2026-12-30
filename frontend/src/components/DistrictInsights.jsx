import { useEffect, useRef, useState } from 'react';
import { LuArrowRight, LuMapPin, LuSprout } from 'react-icons/lu';
import { API_URL } from '../config';
import { PageHeading, Loading } from './Interface';
import './DistrictInsights.css';

const endpoint = API_URL + '/api/district-crop-insights';
const match = (list, value) => list.find(item => item.toLowerCase() === value.trim().toLowerCase());
const hindiSeasons = {Kharif:'खरीफ', Rabi:'रबी', Summer:'ग्रीष्म', Winter:'सर्दी', Autumn:'शरद', 'Whole Year':'पूरा वर्ष'};

function SearchField({label, name, items, value, onChange, disabled, placeholder}) {
    return <label>{label}
        <input type="search" list={name} value={value} disabled={disabled} placeholder={placeholder}
            autoComplete="off" onChange={e=>onChange(e.target.value)} required />
        <datalist id={name}>{items.map(item=><option key={item} value={item}/>)}</datalist>
    </label>;
}

export default function DistrictInsights({hi}) {
    const [data,setData] = useState(null);
    const [retry,setRetry] = useState(0);
    const [state,setState] = useState('');
    const [district,setDistrict] = useState('');
    const [season,setSeason] = useState('');
    const [result,setResult] = useState(null);
    const [error,setError] = useState('');
    const [busy,setBusy] = useState(false);
    const pending = useRef(null);
    const say = (en,hindi) => hi?hindi:en;
    const messages = {
        load:say('District list unavailable. Please retry.','ज़िला सूची उपलब्ध नहीं है। फिर प्रयास करें।'),
        place:say('Choose a matching state and district from the lists.','सूची से सही राज्य और ज़िला चुनें।'),
        profile:say('This district has an incomplete soil profile.','इस ज़िले की मिट्टी की जानकारी अधूरी है।'),
        unavailable:say('Historical predictions are unavailable. Please try again.','ऐतिहासिक अनुमान उपलब्ध नहीं हैं। फिर प्रयास करें।'),
    };

    useEffect(()=>{
        const controller = new AbortController();
        const {signal} = controller;
        fetch(endpoint,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])})
            .then(async response=>{
                if (!response.ok) throw new Error();
                const catalog = await response.json();
                if (!catalog.locations || !Array.isArray(catalog.seasons)) throw new Error();
                if (!signal.aborted) setData(catalog);
            }).catch(()=>{if (!signal.aborted) setError('load');});
        return ()=>{controller.abort();pending.current?.abort();};
    },[retry]);

    const states = Object.keys(data?.locations || {}).sort();
    const selected = match(states,state);
    const districts = selected ? data.locations[selected] : [];
    const chosen = match(districts,district);
    function reset() {setError('');setResult(null);}
    async function submit(e) {
        e.preventDefault();
        if (busy) return;
        reset();
        if (!selected || !chosen) {setError('place');return;}
        setBusy(true);
        const controller = new AbortController();
        pending.current = controller;
        try {
            const response = await fetch(endpoint,{
                method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({state:selected,district:chosen,season}),
                signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)]),
            });
            if (controller.signal.aborted) return;
            if (!response.ok) {
                setError(response.status===422?'profile':response.status===404?'place':'unavailable');
                return;
            }
            const item = await response.json();
            if (item.predictions?.length !== 3 || !item.predictions.every(p=>p.crop && Number.isFinite(p.probability))) throw new Error();
            if (!controller.signal.aborted) setResult(item);
        } catch {
            if (!controller.signal.aborted) setError('unavailable');
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }
    const title = say('Historical crop predictions','ऐतिहासिक फसल अनुमान');
    return <div className="district-insights">
        <PageHeading title={say('District Crop Insights','ज़िला फसल विश्लेषण')}
            eyebrow={say('India · 1997–2015','भारत · 1997–2015')}
            description={say('Explore which crops the model associates with a district and season using 34,903 historical records.',
                '34,903 ऐतिहासिक रिकॉर्ड के आधार पर ज़िले और मौसम से जुड़ी फसलों का अनुमान देखें।')}/>
        <section className="panel">
            <h2 className="section-title flex items-center gap-2"><LuMapPin/>{say('Location and season','स्थान और मौसम')}</h2>
            {!data && !error && <Loading label={say('Loading districts','ज़िले लोड हो रहे हैं')}/>}
            {data && <form onSubmit={submit}>
                <SearchField label={say('State or union territory','राज्य या केंद्र शासित प्रदेश')} name="insight-states"
                    items={states} value={state} disabled={busy} placeholder={say('Search states','राज्य खोजें')}
                    onChange={v=>{setState(v);setDistrict('');reset();}}/>
                <SearchField label={say('District','ज़िला')} name="insight-districts" items={districts}
                    value={district} disabled={busy || !selected} placeholder={say('Search districts','ज़िला खोजें')}
                    onChange={v=>{setDistrict(v);reset();}}/>
                <label>{say('Season','मौसम')}
                    <select required disabled={busy} value={season} onChange={e=>{setSeason(e.target.value);reset();}}>
                        <option value="">{say('Choose season','मौसम चुनें')}</option>
                        {data.seasons.map(s=><option key={s} value={s}>{hi?hindiSeasons[s]||s:s}</option>)}
                    </select>
                </label>
                <button className="primary-button" disabled={busy}>{busy?say('Predicting…','अनुमान जारी…'):say('View predictions','अनुमान देखें')}<LuArrowRight/></button>
            </form>}
            {state && !selected && <p className="mt-2">{say('Select a listed state to unlock district search.','ज़िला खोजने के लिए सूची से राज्य चुनें।')}</p>}
            {error && <p role="alert" className="mt-3">{messages[error]}</p>}
            {error==='load' && <button className="outline-button mt-2" onClick={()=>{reset();setRetry(n=>n+1);}}>{say('Retry','फिर प्रयास करें')}</button>}
        </section>
        <section aria-live="polite" aria-busy={busy}>
            <h2 className="section-title">{title}</h2>
            <p>{say('Model probabilities describe historical patterns. They do not guarantee suitability, yield or profit for your farm.',
                'मॉडल की संभावनाएँ ऐतिहासिक रुझान दिखाती हैं। ये आपके खेत की उपयुक्तता, उपज या लाभ की गारंटी नहीं देतीं।')}</p>
            {result && <>
                <p className="district-context">{result.district}, {result.state} · {hi?hindiSeasons[season]:season} · {say('Profile year','प्रोफ़ाइल वर्ष')} {result.profile_year}</p>
                <ol>{result.predictions.map(({crop,probability},i)=><li key={crop} className="panel">
                    <div><span>{probability === 0 ? say('Tied at zero','शून्य पर बराबर') : say('Rank ','क्रम ')+(i+1)}</span><LuSprout aria-hidden="true"/></div>
                    <h3>{crop}</h3>
                    <p>{say('Model probability','मॉडल की संभावना')} · <strong>{probability>0 && probability<0.00005 ? '<0.01' : (probability*100).toFixed(2)}%</strong></p>
                </li>)}</ol>
                {result.predictions.some(p=>p.probability===0) && <p className="mt-3">{say(
                    'Zero-score crops are shown in model order. The model gives them no support for this selection.',
                    'शून्य अंक वाली फसलें मॉडल के क्रम में हैं। इस चयन के लिए मॉडल में इनके पक्ष में कोई संकेत नहीं है।')}</p>}
            </>}
        </section>
        <aside className="district-evaluation">
            <div><h2>{say('Hardest retrospective evaluation','सबसे कठिन ऐतिहासिक मूल्यांकन')}</h2>
                <p>{say('Tested on unseen district groups and later years within 1997–2015.',
                    '1997–2015 के दौरान प्रशिक्षण से अलग ज़िला समूहों और बाद के वर्षों पर परीक्षण।')}</p></div>
            <div>{say('Accuracy','सटीकता')}<strong>62.43%</strong></div>
            <div>{say('Macro F1','मैक्रो F1')}<strong>0.3145</strong></div>
        </aside>
    </div>;
}
