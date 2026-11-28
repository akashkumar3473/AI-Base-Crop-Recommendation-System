import SensorCard from './SensorCard';
import { sensorMetrics } from './sensorMetrics';

function SensorOverview({ sensorData, sensorStatus, t }) {
    const status = {
        loading: t.sensorLoading || 'Checking for sensor readings…',
        ready: '',
        empty: t.sensorEmpty || 'Waiting for the first sensor reading.',
        unavailable: t.sensorUnavailable || 'The sensor service is currently unavailable.',
    }[sensorStatus];

    return (
        <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">{t.sensorOverview}</h2>
            {status && <p role="status" className="mt-1.5 text-sm text-slate-600">{status}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {sensorMetrics.map(({ key, label, unit, icon }) => (
                    <SensorCard key={key} icon={icon} label={t[key] || label} value={sensorData?.[key]} unit={unit} />
                ))}
            </dl>
        </section>
    );
}

export default SensorOverview;
