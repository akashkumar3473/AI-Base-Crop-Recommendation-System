import { useEffect, useRef, useState } from 'react';
import { LuCheck, LuPlus, LuSprout } from 'react-icons/lu';
import { PageHeading, Loading } from './Interface';
import StartCultivation from './StartCultivation';
import CropCalendar, { TaskRow } from './CropCalendar';
import GrowthTracker from './GrowthTracker';
import { formatDate, indiaDay, shift } from './calendarTools';
import './Cultivation.css';

function DailyTasks({active, hi, today, pending, mutate, farms}) {
    const [week, setWeek] = useState(false);
    const end = shift(today, 7);
    const rows = active.flatMap(c => c.tasks.filter(t => week ? t.day > today && t.day <= end :
        t.day <= today && (!t.done || t.day === today || t.done === today)).map(task => ({task,c})));
    rows.sort((a,b) => a.task.day.localeCompare(b.task.day));
    const count = rows.filter(r => !r.task.done).length;
    return <section className="panel season-daily">
        <div className="season-line">
            <div><p className="eyebrow">{formatDate(today,hi)} · IST</p>
                <h2 className="section-title">{hi?'दैनिक कार्य':'Daily tasks'} · {hi?'सभी खेत':'All farms'}</h2>
            </div>
            <div className="season-line season-chips">
                <button aria-pressed={!week} onClick={() => setWeek(false)}>{hi?'आज और बकाया':'Today & overdue'}</button>
                <button aria-pressed={week} onClick={() => setWeek(true)}>{hi?'अगले 7 दिन':'Next 7 days'}</button>
            </div>
        </div>
        <p role="status">{count ? count + (hi?' शेष':' remaining') :
            (hi?'कोई कार्य शेष नहीं।':'No outstanding tasks for this period.')}</p>
        <div className="season-list">
            {rows.map(({task,c}) => <TaskRow key={task.id} {...{task,hi,today,pending}}
                subtitle={farms.get(c.farm_id).name + ' · ' + c.crop}
                toggle={t => mutate(c.id,'/tasks/' + t.id,{done:!t.done},'PATCH')}/>)}
        </div>
    </section>;
}

export default function Cultivation({ request, farms, loading, error, onRefresh, seed, clearSeed, hi }) {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const [creating, setCreating] = useState(Boolean(seed));
    const [selected, setSelected] = useState('');
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');
    const [failure, setFailure] = useState('');
    const [today, setToday] = useState(indiaDay);
    const alert = useRef(null);
    const busy = useRef(false);
    useEffect(() => {
        const controller = new AbortController();
        request('/api/cycles', { signal: controller.signal }).then(result => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(result.cycles) || !result.guides || !result.aliases) throw new Error();
            setData(result);
            setToday(result.today);
        }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => controller.abort();
    }, [request,retry]);
    useEffect(() => {
        const tick = () => setToday(indiaDay());
        const timer = setInterval(tick,60000);
        document.addEventListener('visibilitychange',tick);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange',tick); };
    }, []);
    useEffect(() => { if (failure) alert.current?.focus(); }, [failure]);

    if (error || failed) return <div className="panel season-line">
        <p role="alert">{hi?'कैलेंडर लोड नहीं हुआ।':'Could not load the crop calendar.'}</p>
        <button className="outline-button" onClick={() => {setFailed(false); setRetry(n => n+1); onRefresh();}}>{hi?'फिर कोशिश करें':'Try again'}</button>
    </div>;
    if (loading || !data) return <Loading label={hi?'लोड हो रहा है':'Loading calendar'}/>;
    const available = farms.filter(f => !f.archived);
    const farmMap = new Map(farms.map(f => [f.id,f]));
    const active = data.cycles.filter(c => !c.finished && farmMap.get(c.farm_id)?.archived === false);
    const cycle = data.cycles.find(c => c.id === selected) || active[0] || data.cycles[0];
    const farm = farmMap.get(cycle?.farm_id);
    const locked = Boolean(cycle?.finished || !farm || farm.archived);
    const showForm = creating || !cycle;
    function reset() { setFailure(''); setMessage(''); }

    async function mutate(id, path, body, method='POST') {
        if (busy.current) return false;
        busy.current = true;
        setPending(true);
        reset();
        try {
            const result = await request('/api/cycles' + (id ? '/' + id : '') + path, {method,body});
            if (!result.cycle?.id) throw new Error();
            setData(prev => ({...prev, cycles:id ? prev.cycles.map(c => c.id === id ? result.cycle : c)
                : [result.cycle,...prev.cycles]}));
            if (!id) {
                setSelected(result.cycle.id);
                setCreating(false);
                clearSeed();
                setMessage(hi?'फसल कैलेंडर सहेजा गया।':'Crop calendar saved.');
                window.scrollTo({top:0});
            } else if (method !== 'PATCH') setMessage(hi?'बदलाव सहेजे गए।':'Changes saved.');
            return true;
        } catch (e) {
            setFailure(hi ? (e.status === 409 ? 'फसल चक्र पहले से मौजूद है या अब उपलब्ध नहीं है।' :
                'सहेजा नहीं गया। खेत, तारीख और मान जाँचकर फिर कोशिश करें।') :
                (e.status && e.status < 500 ? e.message : 'Could not confirm the change. Reload to check before retrying.'));
            return false;
        } finally {
            busy.current = false;
            setPending(false);
        }
    }
    const save = (path,body,method) => mutate(cycle?.id,path,body,method);
    return <div className="season">
        <PageHeading eyebrow={hi?'मौसम की योजना':'Season planning'} title={hi?'फसल कैलेंडर':'Crop calendar'}
            description={hi?'बुवाई से कटाई तक कार्य और वृद्धि देखें।':'Track field work and growth from sowing to harvest.'}>
            {!showForm && available.length > 0 && <button className="primary-button" disabled={pending}
                onClick={() => { reset(); setCreating(true); }}><LuPlus/>{hi?'खेती शुरू करें':'Start cultivation'}</button>}
        </PageHeading>
        {failure && <p className="season-error" tabIndex="-1" ref={alert} role="alert">{failure}</p>}
        <span className="sr-only" role="status">{message}</span>
        {!available.length && <div className="panel season-line">
            <p>{hi?'खेत जोड़ें या बहाल करें और फसल कैलेंडर पर लौटें।':'Add or restore a farm, then return to Crop calendar to continue.'}</p>
            <a href="#farms" className="primary-button"><LuSprout/>{hi?'मेरे खेत':'My farms'}</a>
        </div>}
        {showForm && available.length > 0 ? <StartCultivation {...{hi,seed,today,pending}} farms={available}
            guides={data.guides} aliases={data.aliases} save={(path,body) => mutate('',path,body)}
            cancel={() => {reset(); clearSeed(); setCreating(false); if (!cycle) location.hash='farms';}}/> :
            cycle && <div className="season-layout">
                <div className="season-stack">
                    <label className="season-picker">{hi?'फसल चक्र':'Crop cycle'}
                        <select value={cycle.id} disabled={pending} onChange={e => {reset();setSelected(e.target.value);}}>
                            {data.cycles.map(c => <option key={c.id} value={c.id}>
                                {c.crop} · {farmMap.get(c.farm_id)?.name} · {formatDate(c.sown,hi)}
                                {c.finished ? (hi?' (समाप्त)':' (ended)') : farmMap.get(c.farm_id)?.archived ? (hi?' (संग्रह)':' (archived)'):''}
                            </option>)}
                        </select>
                    </label>
                    <GrowthTracker key={'growth'+cycle.id} {...{cycle,today,hi,save,pending,locked,farm}}/>
                    <CropCalendar key={cycle.id} {...{cycle,today,hi,save,pending,locked}}/>
                </div>
                <aside className="season-stack">
                    {message && <div className="season-saved"><LuCheck/>{message}</div>}
                    <DailyTasks {...{active,hi,today,pending,mutate}} farms={farmMap}/>
                </aside>
            </div>}
    </div>;
}
