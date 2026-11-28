const formatTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function RecentActivity({ latest, t }) {
    const timestamp = Date.parse(latest?.timestamp);
    const time = Number.isFinite(timestamp) ? formatTime.format(timestamp) : latest?.time;

    return (
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">{t.recentActivity}</h2>
            {latest ? (
                <>
                    <p className="mt-2 text-sm text-slate-700">{t.dataUpdated}</p>
                    {time && <time dateTime={latest.timestamp} className="text-xs text-slate-600">{time}</time>}
                </>
            ) : <p className="mt-2 text-sm text-slate-600">{t.emptyActivity || 'No sensor activity recorded.'}</p>}
        </section>
    );
}

export default RecentActivity;
