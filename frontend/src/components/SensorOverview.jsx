import { LuChartNoAxesCombined, LuRefreshCw, LuRadio } from 'react-icons/lu';
import SensorCard from './SensorCard';
import { sensorMetrics } from './sensorMetrics';

export default function SensorOverview({ sensorData, sensorStatus, t, latest, hi, setPage, monitoringOnly, onRetry, stale }) {
    const status = {
        loading: t.sensorLoading,
        ready: stale ? (hi ? 'पुरानी रीडिंग है या समय उपलब्ध नहीं है। इस्तेमाल से पहले जाँचें।' :
            'Reading is over 30 minutes old or its time is unclear. Check before using it.') : '',
        empty: t.sensorEmpty,
        unavailable: [t.sensorUnavailable, latest && (hi ? 'पिछले मान दिखाए गए हैं।' : 'Showing the last known readings.')].filter(Boolean).join(' '),
    }[sensorStatus];
    const busy = sensorStatus === 'loading';
    const timestamp = Date.parse(latest?.timestamp);
    const time = Number.isFinite(timestamp)
        ? new Date(timestamp).toLocaleString(hi ? 'hi-IN' : 'en-IN', { dateStyle:'medium', timeStyle:'short' })
        : latest?.time;
    return <section className="panel sensor-block" aria-labelledby="sensors-title">
        <div className="sensor-head">
            <div>
                <h2 className="section-title" id="sensors-title">{t.sensorOverview}</h2>
                <p><LuRadio/>{hi ? 'साझा ESP32 फ़ीड' : 'Shared ESP32 feed'}
                    {time && <time dateTime={Number.isFinite(timestamp) ? latest.timestamp : undefined}> · {time}</time>}
                </p>
            </div>
            <button type="button" className="outline-button" onClick={onRetry} disabled={busy}>
                <LuRefreshCw/>{hi?'रीफ़्रेश':'Refresh'}
            </button>
        </div>
        <div role="status" className={stale || sensorStatus === 'unavailable' ? 'sensor-caution' : ''}>{status}</div>
        <div className="sensor-grid">
            <dl>
                {sensorMetrics.map(({ key, label, unit, icon, color }) =>
                    <SensorCard key={key} icon={icon} label={t[key] || label} value={sensorData?.[key]}
                        unit={unit} color={color} loading={!latest && busy} hi={hi} />)}
            </dl>
            <button type="button" onClick={() => monitoringOnly
                ? document.getElementById('sensor-trends')?.focus()
                : setPage('sensors')}>
                <LuChartNoAxesCombined size={22}/>{hi?'रुझान देखें':'View trends'}
            </button>
        </div>
    </section>;
}
