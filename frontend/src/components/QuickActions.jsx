import { FiBell, FiDroplet } from 'react-icons/fi';

function QuickActions({ setPage, t }) {
    const buttonClass = 'flex w-full items-center gap-3 py-3.5 text-left text-sm font-medium text-slate-800 hover:text-emerald-900';
    return (
        <section aria-label={t.quickActions} className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-5">
            <button type="button" onClick={() => setPage('notifications')} className={buttonClass}>
                <FiBell aria-hidden="true" className="shrink-0 text-emerald-800" /> {t.viewNotifications}
            </button>
            <button type="button" onClick={() => setPage('weather')} className={buttonClass}>
                <FiDroplet aria-hidden="true" className="shrink-0 text-emerald-800" /> {t.weatherForecast}
            </button>
        </section>
    );
}

export default QuickActions;
