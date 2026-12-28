import { useEffect, useRef, useState } from 'react';
import { LuBellRing, LuCalendarDays, LuCheckCheck, LuDroplets, LuRefreshCw } from 'react-icons/lu';
import { PageHeading, Loading } from './Interface';
import { findIndiaDistrictLocations } from '../indiaDistrictLocations';
import { waterCheck } from '../farmAlerts';
import { formatDate, shift } from './calendarTools';
import './FieldTools.css';
import './Alerts.css';

function LocationPicker({farm,hi,choose}) {
    const [query,setQuery] = useState(farm.location);
    const [places,setPlaces] = useState([]);
    const [status,setStatus] = useState('');
    const ref = useRef(null);
    useEffect(()=>()=>ref.current?.abort(),[]);
    async function search(e) {
        e.preventDefault();
        const controller = new AbortController();
        ref.current = controller;
        setStatus('loading');
        setPlaces([]);
        try {
            const matches = await findIndiaDistrictLocations(query.trim(),AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
            if (!controller.signal.aborted) {setPlaces(matches); setStatus('');}
        } catch {
            if (!controller.signal.aborted) setStatus('error');
        }
    }
    return <form onSubmit={search} className="alert-picker">
        <label>{hi?'ज़िला या नज़दीकी शहर':'District or nearby town'}
            <input required pattern=".*\S.*" maxLength={200} value={query} disabled={status==='loading'}
                onChange={e=>{setQuery(e.target.value);setPlaces([]);setStatus('');}}/>
        </label>
        <button className="primary-button" disabled={status==='loading'}>{status==='loading'?'…':hi?'स्थान खोजें':'Find location'}</button>
        <p className="tool-caption">{hi?'केवल शहर या ज़िला लिखें। खोज और चुने गए स्थान के निर्देशांक Open-Meteo को भेजे जाते हैं।':'Use only a town or district. Open-Meteo receives your search and the selected coordinates.'}</p>
        {status==='error' && <p role="alert">{hi?'स्थान नहीं मिला। राज्य जोड़ें या फिर कोशिश करें।':'Location lookup failed. Add the state or try again.'}</p>}
        {!!places.length && <div className="grid gap-2"><strong>{hi?'पूर्वानुमान के लिए स्थान चुनें':'Select a location for alerts'}</strong>
            {places.map(p=><button key={p.id} type="button" className="outline-button" onClick={()=>choose(farm,p)}>{p.label}</button>)}</div>}
    </form>;
}

function Water({farm,cycle,hi,today}) {
    const [moisture,set] = useState('');
    const {label,action,notes} = waterCheck(cycle,farm,farm.days,today,moisture,hi);
    return <article className="water-row">
        <div>
            <h3>{cycle.crop} {cycle.variety} · {label}</h3>
            <p className="tool-caption">{hi?'अनुमानित चरण':'Estimated stage'} · {formatDate(cycle.sown,hi)}{farm.soil_type && ' · '+farm.soil_type}</p>
            {cycle.sown<=today && cycle.target>today && <label>{hi?'अभी जड़ों के पास नमी':'Root moisture now'}
                <select value={moisture} onChange={e=>set(e.target.value)}>
                    <option value="">{hi?'नहीं जाँची':'Not checked'}</option>
                    <option value="dry">{hi?'सूखी':'Dry'}</option>
                    <option value="wet">{hi?'गीली':'Wet'}</option>
                </select></label>}
        </div>
        <div aria-live="polite"><strong>{action}</strong><p>{notes.join(' ')}</p></div>
    </article>;
}

export default function NotificationPage({alerts,t,hi,error,loading,onRefresh}) {
    const [selected,setSelected] = useState('');
    const {rows,notices,unread,today,failed,calendar,refresh,mark,choose} = alerts;
    const farm = rows.find(f=>f.id===selected) || rows[0];
    const refreshAll = () => {refresh();onRefresh();};
    return <div className="farm-alerts">
        <PageHeading eyebrow={formatDate(today,hi)+' · IST'} title={t.notifications}
            description={hi?'सभी खेतों के अलर्ट और काम। स्थान और पढ़ी गई सूचनाएँ इसी ब्राउज़र में सहेजी जाती हैं।':'Alerts and tasks across your farms. Locations and read status stay in this browser.'}>
            <button className="outline-button" disabled={loading} onClick={refreshAll}><LuRefreshCw/>{hi?'अपडेट करें':'Refresh'}</button>
        </PageHeading>
        {alerts.temporary && <p role="status">{hi?'सेटिंग केवल इस सत्र में रहेंगी।':'Storage unavailable. Settings last for this session only.'}</p>}
        {failed && <p role="alert">{hi?'कैलेंडर उपलब्ध नहीं है। फिर अपडेट करें।':'Calendar unavailable. Refresh to retry tasks and irrigation advice.'}</p>}
        {error ? <p role="alert">{hi?'खेत लोड नहीं हुए। फिर अपडेट करें।':'Could not load farms. Refresh to retry.'}</p> :
        loading && !farm ? <Loading label={t.loading}/> :
        !farm ? <section className="panel"><a href="#farms" className="primary-button">{hi?'अलर्ट के लिए खेत जोड़ें':'Add a farm for alerts'}</a></section> : <>
            <section className="panel">
                <div className="alert-line">
                    <h2 className="section-title">{hi?'सभी खेत':'All farms'} <span className="notice-count" role="status">{t.unread} {unread}</span></h2>
                    {!!unread && <button className="outline-button" onClick={()=>mark(notices)}><LuCheckCheck/>{t.markAllAsRead}</button>}
                </div>
                {!notices.length && <p className="mt-3">{!calendar && !failed ? t.loading :
                    hi?'अभी कोई सूचना नहीं है। नीचे हर खेत का पूर्वानुमान जाँचें।':'No current notices. Check forecast coverage for each farm below.'}</p>}
                <ul>{notices.map(n=><li className="notice-item" data-weather={!n.calendar} key={n.farmId+n.id}>
                    <span className="notice-indicator" aria-hidden="true">{n.calendar?<LuCalendarDays/>:<LuBellRing/>}</span>
                    <div><h3>{n.title}</h3><p className="my-1">{n.message}</p>
                        {n.calendar ? <a href="#calendar">{hi?'दैनिक कार्य देखें':'View daily tasks'}</a> : <>
                            <p className="tool-caption">{n.detail}</p><button className="underline" onClick={()=>{
                                setSelected(n.farmId);document.getElementById('farm-outlook').focus();
                            }}>{hi?'पूर्वानुमान देखें':'View forecast'}</button></>}
                    </div>
                    {!n.read && <button className="outline-button" onClick={()=>mark([n])}>{t.markRead}</button>}
                </li>)}</ul>
            </section>
            <section className="panel" id="farm-outlook" tabIndex={-1}>
                <div className="alert-line">
                    <h2 className="section-title">{hi?'तीन दिनों का पूर्वानुमान':'Three-day outlook'}</h2>
                    <select aria-label={hi?'खेत':'Farm'} value={farm.id} onChange={e=>setSelected(e.target.value)}>
                        {rows.map(f=><option key={f.id} value={f.id}>{f.name} · {f.location}{!f.place?(hi?' · स्थान चुनें':' · Set location'):''}</option>)}
                    </select>
                </div>
                {!farm.place ? <LocationPicker key={farm.id+farm.location} {...{farm,hi,choose}}/> : <>
                    <div className="alert-line my-3">
                        <p>{farm.place.label}{farm.current?.at && ' · '+new Date(farm.current.at).toLocaleTimeString(hi?'hi-IN':'en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST'}</p>
                        <button className="underline" onClick={()=>choose(farm,null)}>{hi?'अलर्ट बंद करें':'Turn off weather alerts'}</button>
                    </div>
                    {!farm.current ? <p role="status">{t.loading}</p> : <>
                        {farm.days.includes(null) && <p role="alert">{hi?'कुछ पूर्वानुमान उपलब्ध नहीं हैं। फिर अपडेट करें।':'Forecast incomplete or unavailable. Refresh to retry.'}</p>}
                        <div className="forecast-strip">{farm.days.map((d,i)=><div key={i}>
                            <strong>{formatDate(shift(today,i),hi)}</strong>
                            {d ? <><h3>{d.minC}–{d.maxC}°C</h3><p>{d.rainMm} {hi?'मिमी वर्षा':'mm rain'}</p>
                                <p>{d.wind} {hi?'किमी/घं हवा':'km/h wind'}</p></> : <p>—</p>}
                        </div>)}</div>
                    </>}
                </>}
                <p className="tool-caption mt-3"><a href="https://open-meteo.com/">Open-Meteo</a> · {hi?'पूरे दिन का अनुमान, आधिकारिक चेतावनी नहीं।':'Full-day estimates, not official warnings.'} <a href="https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_level_wx_forecast.php">{hi?'IMD ज़िला पूर्वानुमान':'IMD district forecast'}</a></p>
                <details className="mt-3"><summary>{hi?'अलर्ट कब मिलते हैं?':'When do alerts appear?'}</summary>
                    <p>{hi?'ऐप खुलने पर और हर 30 मिनट में जाँच। बारिश ≥25 मिमी, हवा ≥30 किमी/घं, तापमान ≥38°C या ≤2°C या आंधी।':'Checked in the open app every 30 minutes. App thresholds are rain ≥25 mm, wind ≥30 km/h, high ≥38°C, low ≤2°C or thunderstorms.'}</p>
                </details>
            </section>
            {!failed && calendar && <section className="panel">
                <h2 className="section-title flex gap-2"><LuDroplets/>{hi?'सिंचाई सलाह':'Irrigation advisory'} · {farm.name}</h2>
                {!farm.place && <p className="mt-2">{hi?'मौसम की सलाह के लिए ऊपर स्थान चुनें।':'Select a location above for weather-based advice.'}</p>}
                {!farm.cycles.length ? <a className="inline-block mt-4" href="#calendar">{hi?'खेती शुरू करें':'Start cultivation'}</a> :
                    <><p className="tool-caption mt-2">{hi?'आज और कल के अनुमान और आपकी जाँच पर आधारित। नमी सहेजी नहीं जाती।':'Based on today and tomorrow plus your field check. Moisture is not saved.'}</p>
                    {farm.cycles.map(c=><Water key={c.id+today} cycle={c} {...{farm,hi,today}}/>)}</>}
            </section>}
        </>}
    </div>;
}
