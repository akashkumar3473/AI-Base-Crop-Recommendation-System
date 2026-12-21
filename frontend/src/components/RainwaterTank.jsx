import { LuDroplet } from 'react-icons/lu';

export default function RainwaterTank({ level, t }) {
    const valid = Number.isFinite(level) && level >= 0 && level <= 100;
    return <section className="panel sensor-note" aria-labelledby="tank-heading">
        <h2 id="tank-heading" className="section-title"><LuDroplet/>{t.rainwaterTank}</h2>
        {valid ? <>
            <p>{Math.round(level)}%</p>
            <meter aria-labelledby="tank-heading" min="0" max="100" value={level}/>
        </> : <p>{t.tankUnavailable || 'No tank reading available.'}</p>}
    </section>;
}
