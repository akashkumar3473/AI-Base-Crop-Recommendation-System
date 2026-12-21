import { formatReading } from './sensorMetrics';

export default function SensorCard({ icon, label, value, unit, loading, hi, color }) {
    const Icon = icon;
    return <div>
        <dt><Icon aria-hidden="true" style={{color}}/>{label}</dt>
        <dd>
            {loading ? <span className="skeleton"/> : Number.isFinite(value)
                ? formatReading.format(value)
                : <><span aria-hidden="true">—</span><span className="sr-only">{hi?'उपलब्ध नहीं':'Unavailable'}</span></>}
            {unit && <small>{unit}</small>}
        </dd>
    </div>;
}
