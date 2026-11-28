import { formatReading } from './sensorMetrics';

function SensorCard({ icon, label, value, unit }) {
    const Icon = icon;
    const available = Number.isFinite(value);

    return (
        <div className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-3.5">
            <dt className="flex items-start gap-2 text-xs font-medium leading-5 text-slate-600 sm:text-sm">
                <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
                <span>{label}</span>
            </dt>
            <dd className="mt-2 flex flex-wrap items-baseline gap-1.5 text-xl font-semibold tabular-nums text-slate-900">
                {available ? (
                    <>
                        {formatReading.format(value)}
                        {unit && <span className="text-xs font-medium text-slate-600">{unit}</span>}
                    </>
                ) : <span aria-label="Unavailable">—</span>}
            </dd>
        </div>
    );
}

export default SensorCard;
