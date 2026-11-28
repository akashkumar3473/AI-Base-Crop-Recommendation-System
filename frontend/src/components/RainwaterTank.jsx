import { FiDroplet } from 'react-icons/fi';

function RainwaterTank({ level, t }) {
    const displayLevel = Number.isFinite(level) ? Math.min(100, Math.max(0, level)) : null;

    return (
        <section className="rounded-2xl border border-stone-200 bg-white p-5" aria-labelledby="tank-heading">
            <h2 id="tank-heading" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <FiDroplet aria-hidden="true" className="shrink-0 text-emerald-800" /> {t.rainwaterTank}
            </h2>
            {displayLevel === null ? (
                <p className="mt-2 text-sm text-slate-600">{t.tankUnavailable || 'No tank reading available.'}</p>
            ) : (
                <>
                    <p className="mt-2 text-sm font-semibold text-emerald-900">{Math.round(displayLevel)}%</p>
                    <div role="meter" aria-labelledby="tank-heading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={displayLevel}
                        className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                        <div className="h-full rounded-full bg-emerald-700" style={{ width: `${displayLevel}%` }} />
                    </div>
                </>
            )}
        </section>
    );
}

export default RainwaterTank;
