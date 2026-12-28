import { useEffect, useMemo, useRef, useState } from 'react';
import { indiaDay } from './components/calendarTools';
import { forecastWindow, taskNotice, weatherNotices } from './farmAlerts';
import { getSowingForecast } from './sowingForecast';

const interval = 30 * 60000;
const key = id => 'bhoomi:alerts:1:' + id;

// Farm UUIDs belong to the authenticated workspace. Never enumerate other farms' keys.
function saved(farm) {
    try {
        const prefs = JSON.parse(localStorage.getItem(key(farm.id)));
        const place = prefs?.place;
        if (place && (prefs.origin !== farm.location || !Number.isFinite(place.latitude) ||
            !Number.isFinite(place.longitude) || typeof place.label !== 'string' || !place.id)) return {};
        return {place, read:Array.isArray(prefs?.read) ? prefs.read : []};
    } catch { return {}; }
}

export function useFarmAlerts({farms,request,error,onRefresh},hi) {
    const [calendar,setCalendar] = useState(null);
    const pendingCalendar = useRef(null);
    const [failed,setFailed] = useState(false);
    const [changes,setChanges] = useState({});
    const [temporary,setTemporary] = useState(false);
    const [weather,setWeather] = useState({});
    const [now,setNow] = useState(Date.now);
    const [retry,setRetry] = useState(0);
    const today = indiaDay();

    useEffect(() => {
        const tick = () => {
            if (!document.hidden) setNow(Date.now());
        };
        const timer = setInterval(tick,60000);
        document.addEventListener('visibilitychange',tick);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange',tick); };
    }, []);
    const period = Math.floor(now/interval);
    const lastPeriod = useRef(period);
    useEffect(()=>{
        if (lastPeriod.current !== period) {
            lastPeriod.current = period;
            onRefresh(true);
        }
    },[period,onRefresh]);
    useEffect(() => {
        const controller = new AbortController();
        pendingCalendar.current = controller;
        const {signal} = controller;
        request('/api/cycles',{signal}).then(data => {
            if (!Array.isArray(data.cycles) || !data.guides || !data.aliases) throw new Error();
            if (!signal.aborted) { setCalendar(data); setFailed(false); }
        }).catch(() => { if (!signal.aborted) setFailed(true); });
        return () => controller.abort();
    },[request,retry,period,today]);

    const fields = useMemo(()=>error ? [] : farms.filter(f=>!f.archived).map(f=>{
        const prefs = changes[f.id]?.origin === f.location ? changes[f.id] : saved(f);
        return {...f,...prefs,cycles:failed ? [] : calendar?.cycles.filter(c=>!c.finished && c.farm_id===f.id) || []};
    }),[farms,calendar,failed,changes,error]);

    // A single fetch per selected town, independent of language, read state and crop count.
    const places = JSON.stringify(Object.fromEntries(fields.filter(f=>f.place).map(f=>[f.place.id,f.place])));
    useEffect(() => {
        const controller = new AbortController();
        const {signal} = controller;
        const queue = Object.values(JSON.parse(places));
        async function worker() {
            while (!signal.aborted && queue.length) {
                const place = queue.shift();
                let result;
                try {
                    const forecast = await getSowingForecast(place,AbortSignal.any([signal,AbortSignal.timeout(15000)]));
                    result = {days:forecastWindow(forecast.days,today),at:Date.now()};
                } catch { result = {error:true}; }
                if (!signal.aborted) setWeather(old=>({...old,[place.id]:{...result,period,today,retry}}));
            }
        }
        const workers = Math.min(queue.length,3);
        for (let n=0;n<workers;n++) void worker();
        return () => controller.abort();
    },[places,period,today,retry]);

    const feed = useMemo(()=>{
        const notices = [];
        const rows = fields.map(f=>{
            const response = weather[f.place?.id];
            const current = response?.today===today && response.period===period && response.retry===retry ? response : null;
            const days = current?.days || [null,null,null];
            const items = [...weatherNotices(f,f.place,days,hi),...f.cycles.flatMap(c=>taskNotice(c,f,today,hi))];
            for (const item of items) notices.push({...item,read:!!f.read?.includes(item.id)});
            return {...f,current,days};
        });
        notices.sort((a,b)=>a.day.localeCompare(b.day) || Number(a.calendar)-Number(b.calendar));
        return {rows,notices,unread:notices.filter(n=>!n.read).length};
    },[fields,weather,today,period,retry,hi]);

    function save(f,place,read) {
        const prefs = {origin:f.location,place,read};
        try {
            if (!place && !read.length) localStorage.removeItem(key(f.id));
            else localStorage.setItem(key(f.id),JSON.stringify(place ? prefs : {read}));
        } catch { setTemporary(true); }
        setChanges(old=>({...old,[f.id]:prefs}));
    }
    function mark(items) {
        for (const f of fields) {
            const ids = items.filter(n=>n.farmId===f.id).map(n=>n.id);
            if (ids.length) save(f,f.place,[...new Set([...(f.read||[]),...ids])].slice(-100));
        }
    }
    function updateCalendar(change) {
        // A background snapshot started before this save may still be in flight.
        pendingCalendar.current?.abort();
        setFailed(false);
        setCalendar(change);
    }
    return {...feed,today,temporary,mark,failed,calendar,setCalendar:updateCalendar,
        choose:(f,place)=>save(f,place,f.read || []),refresh:()=>setRetry(n=>n+1)};
}
