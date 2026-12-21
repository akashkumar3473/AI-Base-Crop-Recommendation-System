import { LuHistory } from 'react-icons/lu';

export default function RecentActivity({ latest, t, hi }) {
    const timestamp = Date.parse(latest?.timestamp);
    const dated = Number.isFinite(timestamp);
    const time = dated ? new Date(timestamp).toLocaleString(hi ? 'hi-IN' : 'en-IN', { dateStyle:'medium', timeStyle:'short' }) : latest?.time;
    return <section className="panel sensor-note">
        <h2 className="section-title"><LuHistory/>{t.recentActivity}</h2>
        {latest ? <>
            <p>{t.dataUpdated}</p>
            {time && <time dateTime={dated ? latest.timestamp : undefined}>{time}</time>}
        </> : <p>{t.emptyActivity || 'No sensor activity recorded.'}</p>}
    </section>;
}
